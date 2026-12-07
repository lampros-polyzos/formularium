package com.demiurgio.formularium.auth;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The bot check against a local stand-in for Cloudflare. Production broke when the client started asking for Brotli-compressed answers (Apache HttpClient,
 * brought by the passkey library, plus the Brotli library brought by OpenPDF, without its native part on Linux): every check ended in a 500.
 */
class TurnstileVerifierTest {
    private HttpServer server;
    private final AtomicReference<String> acceptEncoding = new AtomicReference<>();
    private final AtomicReference<String> body = new AtomicReference<>();

    private String start(String json) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/siteverify", exchange -> {
            acceptEncoding.set(exchange.getRequestHeaders().getFirst("Accept-Encoding"));
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            String accepted = acceptEncoding.get() == null ? "" : acceptEncoding.get();
            byte[] out;
            if (accepted.contains("br")) {
                // what Cloudflare does for a client that says it can read Brotli: a compressed body (any bytes do here; decoding must not even be tried)
                exchange.getResponseHeaders().set("Content-Encoding", "br");
                out = new byte[] { 0x1b, 0x03, 0x00, 0x00 };
            } else {
                out = json.getBytes(StandardCharsets.UTF_8);
            }
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, out.length);
            exchange.getResponseBody().write(out);
            exchange.close();
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/siteverify";
    }

    @AfterEach
    void stop() { if (server != null) server.stop(0); }

    @Test
    void doesNotAskForBrotli_andReadsTheAnswer() throws IOException {
        TurnstileVerifier verifier = new TurnstileVerifier("secret", start("{\"success\":true}"));

        assertThat(verifier.verify("token", "203.0.113.7")).isTrue();
        assertThat(acceptEncoding.get() == null ? "" : acceptEncoding.get()).doesNotContain("br");
        assertThat(body.get()).contains("secret=secret").contains("response=token").contains("remoteip=203.0.113.7");
    }

    @Test
    void aRefusedTokenIsRefused() throws IOException {
        assertThat(new TurnstileVerifier("secret", start("{\"success\":false}")).verify("token", null)).isFalse();
    }

    @Test
    void anUnreachableServiceRefuses_neverThrows() {
        assertThat(new TurnstileVerifier("secret", "http://127.0.0.1:1/siteverify").verify("token", null)).isFalse();
    }

    @Test
    void noSecretLetsEverythingThrough_andNoTokenIsRefused() {
        assertThat(new TurnstileVerifier("", "http://127.0.0.1:1/siteverify").verify(null, null)).isTrue();
        assertThat(new TurnstileVerifier("secret", "http://127.0.0.1:1/siteverify").verify("", null)).isFalse();
    }
}
