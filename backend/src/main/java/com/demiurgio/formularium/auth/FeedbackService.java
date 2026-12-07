package com.demiurgio.formularium.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * "Quick feedback" from the floating button: a bug, an idea or a general note, emailed to the operators through the same mail service and sender as the
 * account emails. Signed-in people only (members and demo guests), and limited, so the button cannot be used to fill the inbox.
 */
@Service
class FeedbackService {
    static final int MAX_PER_USER_PER_HOUR = 5;
    static final int MAX_PER_IP_PER_HOUR = 20;
    static final Map<String, String> TYPES = Map.of("bug", "Bug", "feature", "Feature request", "general", "General");

    private final UserRepository users;
    private final AuthEvents events;
    private final EmailSender mail;
    private final String to;
    private final Clock clock;

    FeedbackService(UserRepository users, AuthEvents events, EmailSender mail, @Value("${app.feedback-to:contact@formularium.dev}") String to, Clock clock) {
        this.users = users;
        this.events = events;
        this.mail = mail;
        this.to = to;
        this.clock = clock;
    }

    void send(UUID userId, AuthRequests.Feedback request, String ip, String userAgent) {
        String label = TYPES.get(request.type());
        if (label == null) throw new ApiException(HttpStatus.BAD_REQUEST, "invalid_request", "Choose bug, feature or general.");
        String message = request.message().strip();
        if (message.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "invalid_request", "Write a message first.");
        UserAccount user = users.findById(userId).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "no_session", "Sign in again."));

        Instant now = clock.instant();
        Instant from = now.minus(Duration.ofHours(1));
        if (events.countForUser(AuthEvents.FEEDBACK_SENT, userId, from, now) >= MAX_PER_USER_PER_HOUR
                || events.count(AuthEvents.FEEDBACK_SENT, "ip", ip, from, now) >= MAX_PER_IP_PER_HOUR) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "too_many_requests", "Thanks for all the feedback! Please wait a little before sending more.");
        }
        events.record(AuthEvents.FEEDBACK_SENT, null, ip, userId, userAgent, now);

        String sender = user.guest() ? "a demo visitor (no address to reply to)" : user.username() + " <" + user.email() + ">";
        String page = request.page() == null || request.page().isBlank() ? "not given" : request.page().strip();
        mail.send(to, "[Formularium feedback] " + label + ": " + firstLine(message),
                message + "\n\n---\nType: " + label + "\nFrom: " + sender + "\nPage: " + page + "\nBrowser: " + UserAgents.describe(userAgent) + "\nSent: " + now);
    }

    /** A short subject from the start of the message. */
    private static String firstLine(String message) {
        String line = message.lines().findFirst().orElse("").strip();
        return line.length() <= 60 ? line : line.substring(0, 57) + "...";
    }
}
