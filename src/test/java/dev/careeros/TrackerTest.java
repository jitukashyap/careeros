package dev.careeros;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.*;

@SpringBootTest(properties={
"spring.security.oauth2.client.registration.career.provider=offline",
"spring.security.oauth2.client.provider.offline.authorization-uri=https://example.test/auth",
"spring.security.oauth2.client.provider.offline.token-uri=https://example.test/token",
"spring.security.oauth2.client.provider.offline.jwk-set-uri=https://example.test/jwk",
"spring.security.oauth2.client.registration.career.client-id=test",
"spring.security.oauth2.client.registration.career.client-secret=test",
"spring.datasource.hikari.maximum-pool-size=1","career.email=false"})
@AutoConfigureMockMvc
class TrackerTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate tx;
    @Autowired Workspace scope;
    String sub=UUID.randomUUID().toString();
    UUID job=UUID.randomUUID(),file=UUID.randomUUID(),owner;
    MockHttpSession session=new MockHttpSession();
    @BeforeEach void create(){
        owner=db.queryForObject("select resolve_member('https://example.test',?,null,true)",UUID.class,sub);
        session.setAttribute("workspace",owner);
    }
    ResultActions call(MockHttpServletRequestBuilder req)throws Exception{
        return mvc.perform(req.session(session).with(oidcLogin().idToken(t->t.issuer("https://example.test").subject(sub))).with(csrf()));
    }
    String data(int v,String stage,String doc){
        return """
         {"id":"%s","company":"Example","title":"Analyst","version":%d,"stage":"%s","location":"Pune",
          "applied":"","salary":"80k","url":"https://example.test/1","mode":"Hybrid","notes":"","description":"","resume":"%s"}
         """.formatted(job,v,stage,doc);
    }
    ResultActions save(int v,String stage,String doc,UUID key)throws Exception{
        return call(put("/api/jobs/"+job).contentType("application/json").header("If-Match",v)
          .header("Idempotency-Key",key).content(data(v,stage,doc)));
    }
    @Test void historyAndRetries()throws Exception{
        UUID key=UUID.randomUUID();
        save(0,"Saved","",key).andExpect(status().isOk());
        save(0,"Saved","",key).andExpect(status().isOk());
        save(0,"Interview","",key).andExpect(status().isConflict());
        save(1,"Applied","",UUID.randomUUID()).andExpect(status().isOk());
        save(1,"Offer","",UUID.randomUUID()).andExpect(status().isPreconditionFailed());
        call(get("/api/workspace")).andExpect(jsonPath("$.history.length()").value(2)).andExpect(jsonPath("$.jobs[0].version").value(2));
    }
    void upload(UUID id)throws Exception{
        call(multipart("/api/files/"+id).file(new MockMultipartFile("file","sample.pdf","application/pdf","%PDF-test".getBytes()))
         .header("Idempotency-Key",UUID.randomUUID())).andExpect(status().isOk());
    }
    @Test void sealAndErase()throws Exception{
        upload(file);
        save(0,"Applied",file.toString(),UUID.randomUUID()).andExpect(status().isOk());
        UUID other=UUID.randomUUID();upload(other);
        save(1,"Applied",other.toString(),UUID.randomUUID()).andExpect(status().isConflict());
        call(delete("/api/files/"+file).header("Idempotency-Key",UUID.randomUUID())).andExpect(status().isConflict());
        call(get("/api/workspace")).andExpect(jsonPath("$.submissions.length()").value(1))
          .andExpect(jsonPath("$.jobs[0].resume").value(file.toString()));
        call(delete("/api/account")).andExpect(status().isOk());
        tx.executeWithoutResult(t->{scope.bind(owner);
          for(String name:List.of("member","job","timeline","submission","resume","receipt"))
            assertEquals(0,db.queryForObject("select count(owner) from "+name,Integer.class));});
    }
    @Test void isolationAcrossReusedConnection()throws Exception{
        upload(file);
        save(0,"Saved","",UUID.randomUUID()).andExpect(status().isOk());
        sub=UUID.randomUUID().toString();create();
        call(get("/api/workspace")).andExpect(jsonPath("$.jobs.length()").value(0)).andExpect(jsonPath("$.docs.length()").value(0));
        call(get("/api/files/"+file)).andExpect(status().isNotFound());
        save(1,"Offer","",UUID.randomUUID()).andExpect(status().isPreconditionFailed());
        save(0,"Applied",file.toString(),UUID.randomUUID()).andExpect(status().isNotFound());
    }
    @Test void reminderAndClosure()throws Exception{
        save(0,"Saved","",UUID.randomUUID()).andExpect(status().isOk());
        UUID r=UUID.randomUUID();
        for(int v=0;v<2;v++){
            call(put("/api/reminders/"+r).contentType("application/json")
              .header("If-Match",v).header("Idempotency-Key",UUID.randomUUID()).content("""
               {"job":"%s","id":"%s","title":"Call","version":%d,"due":"2030-01-0%dT10:00:00Z","done":false}
               """.formatted(job,r,v,v+1))).andExpect(status().isOk());
        }
        save(1,"Closed","",UUID.randomUUID()).andExpect(status().isOk());
        call(get("/api/workspace")).andExpect(jsonPath("$.tasks[0].done").value(true)).andExpect(jsonPath("$.tasks[0].version").value(3));
    }
    @Test void schedulerClaimsOnceAndSkipsCompleted()throws Exception{
        db.queryForObject("select resolve_member('https://example.test',?,'sample@example.test',true)",UUID.class,sub);
        save(0,"Saved","",UUID.randomUUID()).andExpect(status().isOk());
        tx.executeWithoutResult(t->{
            scope.bind(owner);
            db.update("insert into reminder(owner,id,job,title,due,done) values(?,gen_random_uuid(),?,'Reminder',now(),true)",owner,job);
            db.update("insert into reminder(owner,id,job,title,due) values(?,gen_random_uuid(),?,'Due',now())",owner,job);
        });
        assertTrue(db.queryForList("select * from claim_mail()").isEmpty());
        tx.executeWithoutResult(t->{scope.bind(owner);db.update("update member set mail_from=now()-interval '1 minute'");});
        assertEquals(owner,db.queryForObject("select w from claim_mail()",UUID.class));
        assertTrue(db.queryForList("select * from claim_mail()").isEmpty());
    }
    @Test void rawUpdateCreatesHistoryAndPreventsSnapshotTampering()throws Exception{
        upload(file); save(0,"Applied",file.toString(),UUID.randomUUID()).andExpect(status().isOk());
        tx.executeWithoutResult(t->{
            scope.bind(owner);
            db.update("update job set stage='Interview',title='Changed' where id=?",job);
            assertEquals(2,db.queryForObject("select version from job",Integer.class));
            assertEquals(2,db.queryForObject("select count(*) from timeline",Integer.class));
            assertEquals("Analyst",db.queryForObject("select snapshot->>'title' from submission",String.class));
        });
        assertThrows(org.springframework.jdbc.BadSqlGrammarException.class,()->tx.executeWithoutResult(t->{
            scope.bind(owner);db.update("update submission set snapshot='{}'::jsonb");
        }));
    }
    @Test void sessionAndCsrf()throws Exception{
        mvc.perform(get("/api/session")).andExpect(jsonPath("$.signedIn").value(false)).andExpect(jsonPath("$.token").isNotEmpty());
        mvc.perform(get("/api/workspace")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/account").with(oidcLogin())).andExpect(status().isForbidden());
    }
    @Test void inboxReferencesFollowOwnerAndDelete()throws Exception{
        var json=new com.fasterxml.jackson.databind.ObjectMapper();
        var payload=(com.fasterxml.jackson.databind.node.ObjectNode)json.readTree(data(0,"Applied",""));
        String events="""
            [{"id":"1234aabbccdd","at":"2026-10-01T00:00:00Z","source":"Gmail","kind":"Received"}]
            """;
        payload.put("mail",events);
        call(put("/api/jobs/"+job).contentType("application/json").header("If-Match",0)
          .header("Idempotency-Key",UUID.randomUUID()).content(payload.toString())).andExpect(status().isOk());
        call(get("/api/workspace")).andExpect(jsonPath("$.jobs[0].mail").value(events));
        UUID other=db.queryForObject("select resolve_member('https://example.test',?,null,true)",UUID.class,UUID.randomUUID().toString());
        tx.executeWithoutResult(t->{
          scope.bind(other);
          assertEquals(0,db.queryForObject("select count(*) from job where id=?",Integer.class,job));
        });
        call(delete("/api/account")).andExpect(status().isOk());
        tx.executeWithoutResult(t->{
          scope.bind(owner);
          assertEquals(0,db.queryForObject("select count(*) from job where id=?",Integer.class,job));
        });
    }
    @Test void contactsAndOffersSurviveEditsAndCheckDates()throws Exception{
        var mapper=new com.fasterxml.jackson.databind.ObjectMapper();
        var payload=(com.fasterxml.jackson.databind.node.ObjectNode)mapper.readTree(data(0,"Offer",""));
        payload.put("contact","Hiring team").put("offer","Bonus").put("referral","Peer").put("deadline","2027-01-31");
        call(put("/api/jobs/"+job).contentType("application/json").header("If-Match",0)
            .header("Idempotency-Key",UUID.randomUUID()).content(payload.toString())).andExpect(status().isOk());
        payload.put("version",1).put("deadline","2027-02-30");
        call(put("/api/jobs/"+job).contentType("application/json").header("If-Match",1)
            .header("Idempotency-Key",UUID.randomUUID()).content(payload.toString())).andExpect(status().isBadRequest());
        payload.put("deadline","2027-02-28");
        call(put("/api/jobs/"+job).contentType("application/json").header("If-Match",1)
            .header("Idempotency-Key",UUID.randomUUID()).content(payload.toString())).andExpect(status().isOk());
        call(get("/api/workspace")).andExpect(jsonPath("$.jobs[0].contact").value("Hiring team"))
            .andExpect(jsonPath("$.jobs[0].deadline").value("2027-02-28"))
            .andExpect(jsonPath("$.jobs[0].offer").value("Bonus"));
    }
    @Test void gmailConsentIsShortLivedAndAccountBound(){
        var now=java.time.Instant.now();
        var grant=new Gmail.Consent(owner,"abc",now.plusSeconds(300));
        assertTrue(grant.matches("https://accounts.google.com","abc",now));
        assertFalse(grant.matches("https://accounts.google.com","xyz",now));
        assertFalse(grant.matches("https://example.test","abc",now));
        assertFalse(grant.matches("https://accounts.google.com","abc",now.plusSeconds(300)));
    }
    @Test void emailRequiresAConfiguredSenderAndVerifiedAccount() throws Exception {
        call(put("/api/reminder-email").contentType("application/json").content("true")).andExpect(status().isForbidden());
        call(put("/api/reminder-email").contentType("application/json").content("false")).andExpect(status().isOk());
    }
    @Test void gmailReadsTextExcludesAttachmentAndOtherHeaders()throws Exception{
        var message=Gmail.parse(new com.fasterxml.jackson.databind.ObjectMapper().readTree("""
          {"id":"1234aabbccdd","internalDate":"1000000","payload":{"headers":[{"name":"Subject","value":"Thank you for applying"},{"name":"To","value":"private"}],
          "parts":[{"mimeType":"text/plain","body":{"data":"SGVsbG8"}},{"mimeType":"application/pdf","body":{"data":"U2VjcmV0"}}]}}
        """));
        assertEquals("Hello",message.text());
        assertEquals("Thank you for applying",message.subject());
        assertFalse(message.toString().contains("private"));
    }
}
