package com.demiurgio.formularium.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** The floating "Quick feedback" button. Needs a sign-in (a member or a demo guest), like every path not listed as public. */
@RestController
class FeedbackController {
    private final FeedbackService feedback;
    private final ClientAddress clientAddress;

    FeedbackController(FeedbackService feedback, ClientAddress clientAddress) {
        this.feedback = feedback;
        this.clientAddress = clientAddress;
    }

    @PostMapping("/api/v1/feedback")
    ResponseEntity<Void> send(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AuthRequests.Feedback body, HttpServletRequest request) {
        feedback.send(UUID.fromString(jwt.getSubject()), body, clientAddress.of(request), request.getHeader(HttpHeaders.USER_AGENT));
        return ResponseEntity.noContent().build();
    }
}
