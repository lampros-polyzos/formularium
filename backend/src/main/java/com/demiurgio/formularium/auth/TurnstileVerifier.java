package com.demiurgio.formularium.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Map;

/** Cloudflare Turnstile. With no secret configured (development) every request passes. */
@Component
class TurnstileVerifier implements CaptchaVerifier {
    private static final Logger log = LoggerFactory.getLogger(TurnstileVerifier.class);
    static final String VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

    private final String secret;
    private final String url;
    private final RestClient http;

    @Autowired
    TurnstileVerifier(AuthProperties properties) { this(properties.turnstileSecret(), VERIFY_URL); }

    TurnstileVerifier(String secret, String url) {
        this.secret = secret;
        this.url = url;
        // The plain JDK connection, chosen on purpose. RestClient.create() picks Apache HttpClient whenever it is on the classpath (the passkey library brings it),
        // and HttpClient then asks for Brotli-compressed answers because OpenPDF brings the Brotli library, whose native part is missing on the server: every
        // check failed with an UnsatisfiedLinkError. The JDK connection asks for no compression. Short limits: a slow check must not hold a sign-up open.
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder().requestFactory(factory).build();
    }

    @Override
    public boolean verify(String token, String clientIp) {
        if (secret == null || secret.isBlank()) return true;
        if (token == null || token.isBlank()) return false;
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("secret", secret);
        form.add("response", token);
        if (clientIp != null) form.add("remoteip", clientIp);
        try {
            Map<?, ?> result = http.post().uri(url).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(Map.class);
            return result != null && Boolean.TRUE.equals(result.get("success"));
        } catch (RuntimeException | LinkageError e) {
            // A library problem (a LinkageError is an Error, not an exception) must give the same answer as an unreachable service, never a 500
            log.warn("Turnstile could not be reached: {}", e.toString());
            return false;   // when the check cannot be made, do not let the request through
        }
    }
}
