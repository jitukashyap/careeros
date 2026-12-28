package dev.careeros;

import java.util.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.SecurityFilterChain;

@SpringBootApplication
@EnableScheduling
public class Career {
    public static void main(String[] args){SpringApplication.run(Career.class,args);}

    @Bean
    SecurityFilterChain security(HttpSecurity http,JdbcTemplate db) throws Exception {
        return http.authorizeHttpRequests(a -> a.requestMatchers("/","/index.html","/assets/**","/api/session","/error").permitAll()
             .anyRequest().authenticated())
          .headers(h->h.contentSecurityPolicy(c->c.policyDirectives("default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")))
          .exceptionHandling(e->e.authenticationEntryPoint((r,s,x)->s.sendError(401)))
          .oauth2Login(o->o.authorizedClientRepository(new org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository()).successHandler((r,s,a)->{
              OidcUser u=(OidcUser)a.getPrincipal();
              var session=r.getSession();
              var login=(org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken)a;
              if ("gmail".equals(login.getAuthorizedClientRegistrationId())) {
                  var ticket=session.getAttribute("gmail-consent");
                  session.removeAttribute("gmail-consent");
                  if (!(ticket instanceof Gmail.Consent consent) ||
                      !consent.matches(u.getIssuer().toString(),u.getSubject(),java.time.Instant.now()) ||
                      !consent.owner().equals(session.getAttribute("workspace"))) {
                      session.invalidate();
                      s.sendRedirect("/?gmail=mismatch");
                      return;
                  }
                  session.setAttribute("gmail-linked",u.getSubject());
                  s.sendRedirect("/");
                  return;
              }
              session.removeAttribute("gmail-linked");
              session.removeAttribute("gmail-consent");
              UUID owner=db.queryForObject("select resolve_member(?,?,?,true)", UUID.class,
                   u.getIssuer().toString(),u.getSubject(),Boolean.TRUE.equals(u.getEmailVerified())?u.getEmail():null);
              r.getSession().setAttribute("workspace",owner);
              s.sendRedirect("/");
          }))
          .logout(l->l.logoutUrl("/api/logout").logoutSuccessHandler((r,s,a)->s.setStatus(204))).build();
    }
}
