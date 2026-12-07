package com.demiurgio.formularium.auth;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** The floating feedback button: signed-in people only, emailed to the operators' address with who sent it and from where, and limited per person. */
@SpringBootTest
@AutoConfigureMockMvc
class FeedbackTest {

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate jdbc;
    @MockitoBean private EmailSender mail;
    @MockitoBean private PasswordBreachChecker breach;

    @BeforeEach
    void clean() {
        jdbc.update("delete from auth_events");
        jdbc.update("delete from refresh_tokens");
        jdbc.update("delete from app_users");
        clearInvocations(mail);
        when(breach.isBreached(anyString())).thenReturn(false);
    }

    private MvcResult send(String json, String token, String ip) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/v1/feedback").contentType(MediaType.APPLICATION_JSON).content(json)
                .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0").with(r -> { r.setRemoteAddr(ip); return r; });
        if (token != null) request.header("Authorization", "Bearer " + token);
        return mvc.perform(request).andReturn();
    }

    private String[] register() throws Exception {
        String name = "f" + UUID.randomUUID().toString().substring(0, 8);
        MvcResult r = mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + name + "@example.com\",\"password\":\"correct horse battery\",\"username\":\"" + name + "\"}")).andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(201);
        return new String[] { name, JsonPath.read(r.getResponse().getContentAsString(), "$.accessToken") };
    }

    private static String feedback(String type, String message) {
        return "{\"type\":\"" + type + "\",\"message\":\"" + message + "\",\"page\":\"/studio\"}";
    }

    @Test
    void sendsTheMessageToTheOperators_withWhoSentItAndFromWhichPage() throws Exception {
        String[] m = register();

        MvcResult r = send(feedback("bug", "The save button does nothing\\nwhen offline"), m[1], "10.60.0.1");

        assertThat(r.getResponse().getStatus()).isEqualTo(204);
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq("contact@formularium.dev"), eq("[Formularium feedback] Bug: The save button does nothing"), body.capture());
        assertThat(body.getValue()).contains("when offline").contains("Type: Bug").contains(m[0] + "@example.com").contains("Page: /studio").contains("Chrome on Windows");
    }

    @Test
    void needsASignIn() throws Exception {
        assertThat(send(feedback("general", "hello"), null, "10.60.0.2").getResponse().getStatus()).isEqualTo(401);
        verify(mail, never()).send(anyString(), startsWith("[Formularium feedback]"), anyString());
    }

    @Test
    void refusesAnUnknownType_anEmptyMessage_andOneTooLong() throws Exception {
        String token = register()[1];
        assertThat(send(feedback("praise", "hello"), token, "10.60.0.3").getResponse().getStatus()).isEqualTo(400);
        assertThat(send(feedback("general", "   "), token, "10.60.0.3").getResponse().getStatus()).isEqualTo(400);
        assertThat(send(feedback("general", "x".repeat(5001)), token, "10.60.0.3").getResponse().getStatus()).isEqualTo(400);
        assertThat(send(feedback("general", "x".repeat(5000)), token, "10.60.0.3").getResponse().getStatus()).isEqualTo(204);
        verify(mail, times(1)).send(anyString(), startsWith("[Formularium feedback]"), anyString());
    }

    @Test
    void isLimitedPerPersonPerHour() throws Exception {
        String token = register()[1];
        for (int i = 0; i < FeedbackService.MAX_PER_USER_PER_HOUR; i++) {
            assertThat(send(feedback("feature", "idea " + i), token, "10.60.1." + i).getResponse().getStatus()).isEqualTo(204);
        }
        MvcResult blocked = send(feedback("feature", "one more"), token, "10.60.1.99");
        assertThat(blocked.getResponse().getStatus()).isEqualTo(429);
        assertThat((String) JsonPath.read(blocked.getResponse().getContentAsString(), "$.error.code")).isEqualTo("too_many_requests");
        verify(mail, times(FeedbackService.MAX_PER_USER_PER_HOUR)).send(anyString(), startsWith("[Formularium feedback]"), anyString());
    }

    @Test
    void aDemoGuestCanSendToo_withoutAnAddressToReplyTo() throws Exception {
        MvcResult guest = mvc.perform(post("/api/v1/auth/guest").contentType(MediaType.APPLICATION_JSON).content("{}").with(r -> { r.setRemoteAddr("10.60.2.1"); return r; })).andReturn();
        if (guest.getResponse().getStatus() / 100 != 2) return;   // demo switched off in this configuration
        String token = JsonPath.read(guest.getResponse().getContentAsString(), "$.accessToken");

        assertThat(send(feedback("general", "nice demo"), token, "10.60.2.1").getResponse().getStatus()).isEqualTo(204);
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq("contact@formularium.dev"), startsWith("[Formularium feedback] General"), body.capture());
        assertThat(body.getValue()).contains("a demo visitor").doesNotContain("@guest.invalid");
    }
}
