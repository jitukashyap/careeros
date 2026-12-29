package dev.careeros;

import java.util.*;
import java.time.*;
import java.sql.Timestamp;
import java.io.IOException;
import java.net.URI;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.beans.factory.annotation.Value;

@RestController
@RequestMapping("/api")
@Transactional
class Tracker {
    private final Workspace workspace;
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    @Value("${career.email:false}") boolean email;
    @Value("${career.gmail:false}") boolean gmail;
    Tracker(Workspace workspace,ObjectMapper mapper){
        this.workspace=workspace; this.db=workspace.db;this.mapper=mapper;
    }
    record Job(@NotNull UUID id,int version,@NotBlank @Size(max=240) String company,
       @NotBlank @Size(max=240) String title,@NotNull @Size(max=240) String location,
       @NotNull @Size(max=40) String mode,@NotNull @Size(max=240) String salary,
       @NotNull @Size(max=2048) String url,@NotNull @Size(max=5000) String notes,
       @NotNull @Size(max=40000) String description,@NotNull @Pattern(regexp="Saved|Applied|Interview|Offer|Closed") String stage,
       String applied,UUID resume,boolean archived,@Size(max=16000) String mail,@Size(max=24000) String practice,
       @Size(max=240) String contact,@Size(max=240) String referral,
       @Size(max=1200) String offer,@Size(max=10) String deadline) {
        Job {
            contact=Objects.toString(contact,"");
            referral=Objects.toString(referral,"");
            offer=Objects.toString(offer,"");
            deadline=Objects.toString(deadline,"");
        }
    }
    record Reminder(@NotNull UUID id,int version,@NotNull UUID job,
       @NotBlank @Size(max=240) String title,@NotNull Instant due,boolean done){}
    private void check(boolean ok,HttpStatus status){if(!ok)throw new ResponseStatusException(status);}
    private void changed(int n){check(n==1,HttpStatus.PRECONDITION_FAILED);}
    @GetMapping("/session")
    Map<String,Object> session(@AuthenticationPrincipal OidcUser user,CsrfToken csrf) {
        return Map.of("signedIn",user!=null,"token",csrf.getToken());
    }
    @PutMapping("/reminder-email")
    void preference(@AuthenticationPrincipal OidcUser user,HttpSession session,@RequestBody boolean enabled){
        UUID owner=workspace.enter(user,session);
        if(enabled)check(email&&Boolean.TRUE.equals(user.getEmailVerified())&&user.getEmail()!=null,HttpStatus.FORBIDDEN);
        db.update("update member set mail_from=case when ? then coalesce(mail_from,now()) else null end where owner=?",enabled,owner);
    }
    @GetMapping("/workspace")
    Map<String,Object> read(@AuthenticationPrincipal OidcUser user,HttpSession session){
        workspace.enter(user,session);
        var state=new LinkedHashMap<String,Object>();
        state.put("name",Optional.ofNullable(user.getFullName()).orElse("My workspace"));
        boolean available=email&&Boolean.TRUE.equals(user.getEmailVerified())&&user.getEmail()!=null;
        state.put("emailAvailable",available);
        state.put("emailEnabled",available&&Boolean.TRUE.equals(db.queryForObject("select mail_from is not null from member",Boolean.class)));
        state.put("gmailConnected",gmail&&user.getSubject().equals(session.getAttribute("gmail-linked")));
        state.put("gmailEnabled",gmail);
        state.put("jobs",db.queryForList("""
          select id,version,company,title,location,mode,salary,url,notes,description,stage,
          coalesce(to_char(applied,'YYYY-MM-DD'),'') as applied,coalesce(resume::text,'') as resume,
          archived,created,updated,mail,practice,contact,referral,offer,deadline from job order by updated desc
          """));
        state.put("tasks",db.queryForList("select id,job,version,title,due,done from reminder order by due"));
        state.put("docs",db.queryForList("select id,name,octet_length(content) as size,created from resume order by created desc"));
        state.put("history",db.queryForList("select job,stage,at from timeline order by at"));
        state.put("submissions",db.queryForList("select job,resume,recorded,snapshot::text as snapshot from submission"));
        return state;
    }
    @PutMapping("/jobs/{id}")
    void job(@AuthenticationPrincipal OidcUser user,HttpSession session,@PathVariable UUID id,
       @RequestHeader("If-Match") int v,@RequestHeader("Idempotency-Key") UUID key,
       @RequestBody @Valid Job j)throws IOException{
        UUID owner=workspace.enter(user,session);
        check(id.equals(j.id)&&v==j.version&&v>=0,HttpStatus.BAD_REQUEST);
        if(workspace.replay(owner,key,"job",mapper.writeValueAsBytes(j)))return;
        java.sql.Date applied=null;
        try{
            if(!j.deadline.isBlank())LocalDate.parse(j.deadline);
            if(j.applied!=null&&!j.applied.isBlank())applied=java.sql.Date.valueOf(LocalDate.parse(j.applied));
            if(!j.url.isBlank()){
                URI link=URI.create(j.url);
                check(link.getHost()!=null&&Set.of("http","https").contains(link.getScheme()),HttpStatus.BAD_REQUEST);
            }
        }catch(IllegalArgumentException|DateTimeException ex){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
        if(j.practice!=null){
            try{
                var answers=mapper.readTree(j.practice);
                check(answers.isObject() && answers.size()<=40,HttpStatus.BAD_REQUEST);
                for(var answer:answers)check(answer.isTextual() && answer.asText().length()<=3000,HttpStatus.BAD_REQUEST);
            }catch(IOException e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
        }
        if(j.mail!=null){
            try{
                var events=mapper.readTree(j.mail);
                check(events.isArray()&&events.size()<=60,HttpStatus.BAD_REQUEST);
                for(var event:events){
                    check(event.isObject()&&(event.size()==4||event.size()==5&&event.path("handled").isBoolean())&&event.path("id").asText().matches("[a-f0-9]{10,32}|local-[a-f0-9]{64}")
                        &&event.path("kind").isTextual()&&event.path("kind").asText().length()<=60
                        &&event.path("source").isTextual()&&event.path("source").asText().length()<=40,HttpStatus.BAD_REQUEST);
                    Instant.parse(event.path("at").asText());
                }
            }catch(IOException|DateTimeException ex){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
        }
        if(j.resume!=null)check(!db.queryForList("select id from resume where id=?",j.resume).isEmpty(),HttpStatus.NOT_FOUND);
        if(v==0){
            check(db.queryForObject("select count(*) from job",Long.class)<500,HttpStatus.TOO_MANY_REQUESTS);
            changed(db.update("""
               insert into job(owner,id,company,title,location,mode,salary,url,notes,description,stage,applied,resume,archived,mail,practice,contact,referral,offer,deadline)
               values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) on conflict do nothing
               """,owner,id,j.company,j.title,j.location,j.mode,j.salary,j.url,j.notes,j.description,j.stage,applied,j.resume,j.archived,j.mail,j.practice,j.contact,j.referral,j.offer,j.deadline));
        }else changed(db.update("""
            update job set company=?,title=?,location=?,mode=?,salary=?,url=?,notes=?,description=?,stage=?,
            applied=?,resume=?,archived=?,mail=?,practice=?,contact=?,referral=?,offer=?,deadline=? where id=? and version=?
            """,j.company,j.title,j.location,j.mode,j.salary,j.url,j.notes,j.description,j.stage,applied,j.resume,j.archived,j.mail,j.practice,j.contact,j.referral,j.offer,j.deadline,id,v));
    }
    @PutMapping("/reminders/{id}")
    void task(@AuthenticationPrincipal OidcUser user,HttpSession session,@PathVariable UUID id,
       @RequestHeader("If-Match") int v,@RequestHeader("Idempotency-Key") UUID key,
       @RequestBody @Valid Reminder r)throws IOException{
        UUID owner=workspace.enter(user,session);
        check(id.equals(r.id)&&v==r.version&&v>=0,HttpStatus.BAD_REQUEST);
        if(workspace.replay(owner,key,"task",mapper.writeValueAsBytes(r)))return;
        check(!db.queryForList("select id from job where id=? and not archived and stage<>'Closed'",r.job).isEmpty(),HttpStatus.NOT_FOUND);
        if(v==0){
            check(db.queryForObject("select count(*) from reminder",Long.class)<2000,HttpStatus.TOO_MANY_REQUESTS);
            changed(db.update("insert into reminder(owner,id,job,title,due,done) values(?,?,?,?,?,?) on conflict do nothing",
                owner,id,r.job,r.title,Timestamp.from(r.due),r.done));
        }else changed(db.update("""
           update reminder set job=?,title=?,due=?,done=?,delivery='pending',version=version+1 where id=? and version=?
           """,r.job,r.title,Timestamp.from(r.due),r.done,id,v));
    }
    @PostMapping("/files/{id}")
    void upload(@AuthenticationPrincipal OidcUser user,HttpSession session,@PathVariable UUID id,
        @RequestHeader("Idempotency-Key") UUID key,@RequestParam MultipartFile file)throws IOException{
        UUID owner=workspace.enter(user,session);
        byte[] data=file.getBytes();
        String name=Objects.requireNonNullElse(file.getOriginalFilename(),"resume.pdf").replaceAll("[^a-zA-Z0-9 _.-]","_");
        check(name.length()<=255&&data.length<=3145728&&data.length>=5&&
           Arrays.equals(Arrays.copyOf(data,5),"%PDF-".getBytes(java.nio.charset.StandardCharsets.US_ASCII)),HttpStatus.BAD_REQUEST);
        if(workspace.replay(owner,key,"file/"+id+"/"+name,data))return;
        check(db.queryForObject("select count(*) from resume",Long.class)<20,HttpStatus.TOO_MANY_REQUESTS);
        db.update("insert into resume(owner,id,name,content) values(?,?,?,?)",owner,id,name,data);
    }
    @GetMapping("/files/{id}")
    ResponseEntity<byte[]> download(@AuthenticationPrincipal OidcUser user,HttpSession session,@PathVariable UUID id){
        workspace.enter(user,session);
        var bytes=db.queryForList("select content from resume where id=?",byte[].class,id);
        check(!bytes.isEmpty(),HttpStatus.NOT_FOUND);
        return ResponseEntity.ok().header("Content-Disposition","attachment; filename=resume.pdf")
           .contentType(MediaType.APPLICATION_OCTET_STREAM).body(bytes.getFirst());
    }
    @DeleteMapping("/{type:jobs|reminders|files}/{id}")
    void remove(@AuthenticationPrincipal OidcUser user,HttpSession session,
       @PathVariable String type,@PathVariable UUID id,@RequestHeader(value="If-Match",defaultValue="-1") int v,
       @RequestHeader("Idempotency-Key") UUID key){
        UUID owner=workspace.enter(user,session);
        if(workspace.replay(owner,key,"delete/"+type+"/"+id+"/"+v,new byte[0]))return;
        switch(type){
            case "jobs" -> changed(db.update("delete from job where id=? and version=?",id,v));
            case "reminders" -> changed(db.update("delete from reminder where id=? and version=?",id,v));
            case "files" -> {
              check(db.queryForList("select id from job where resume=?",id).isEmpty(),HttpStatus.CONFLICT);
              check(db.update("delete from resume where id=?",id)==1,HttpStatus.NOT_FOUND);
            }
        }
    }
    @DeleteMapping("/account")
    void erase(@AuthenticationPrincipal OidcUser user,HttpSession session){
        UUID owner=workspace.enter(user,session);
        changed(db.update("delete from member where owner=?",owner));
        session.invalidate();
    }
}
@RestControllerAdvice
class ConflictHandler {
    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail conflict(){return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,"Record is locked or in use.");}
}
