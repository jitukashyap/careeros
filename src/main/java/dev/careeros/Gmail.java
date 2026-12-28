package dev.careeros;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.oauth2.client.*;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@ConditionalOnProperty(name="career.gmail",havingValue="true")
class Gmail {
    static final String SCOPE="https://www.googleapis.com/auth/gmail.readonly";
    static final String ROOT="https://gmail.googleapis.com/gmail/v1/users/me/messages";
    static final String QUERY="newer_than:90d -in:sent {subject:application subject:applied subject:applying subject:interview subject:assessment \"received your application\" \"thank you for your interest\" \"not moving forward\"}";
    static final String FIELDS="id,internalDate,payload(headers,mimeType,body/data,parts(mimeType,body/data,parts(mimeType,body/data)))";
    private final Workspace workspace;
    private final ObjectMapper mapper;
    private final TransactionTemplate tx;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final Semaphore slots=new Semaphore(4);

    Gmail(Workspace workspace,ObjectMapper mapper,TransactionTemplate tx){
        this.workspace=workspace; this.mapper=mapper; this.tx=tx;
    }
    record Page(String page){}
    record Message(String id,Instant at,String subject,String from,String text){}
    record Results(List<Message> messages,String next){}
    static String encode(String value){return URLEncoder.encode(value,StandardCharsets.UTF_8);}

    record Consent(UUID owner,String subject,Instant until) {
        boolean matches(String issuer,String sub,Instant now){
            return "https://accounts.google.com".equals(issuer)&&subject.equals(sub)&&now.isBefore(until);
        }
    }
    @PostMapping("/api/inbox/connect")
    void begin(HttpServletRequest request,OAuth2AuthenticationToken auth){
        if(!(auth.getPrincipal() instanceof OidcUser u) ||
            !"https://accounts.google.com".equals(u.getIssuer().toString()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var session=request.getSession();
        UUID owner=tx.execute(status->workspace.enter(u,session));
        session.setAttribute("gmail-consent",new Consent(owner,u.getSubject(),Instant.now().plusSeconds(300)));
    }
    @DeleteMapping("/api/inbox/connect")
    void disconnect(HttpServletRequest request,jakarta.servlet.http.HttpServletResponse response,OAuth2AuthenticationToken auth){
        var session=request.getSession();
        tx.executeWithoutResult(status->workspace.enter((OidcUser)auth.getPrincipal(),session));
        session.removeAttribute("gmail-linked");
        session.removeAttribute("gmail-consent");
        new HttpSessionOAuth2AuthorizedClientRepository().removeAuthorizedClient("gmail",auth,request,response);
    }

    @PostMapping("/api/inbox/scan")
    ResponseEntity<Results> scan(HttpServletRequest request,OAuth2AuthenticationToken auth,@RequestBody Page input){
        if(input.page==null||input.page.length()>1024)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if(auth==null||!(auth.getPrincipal() instanceof OidcUser user)||
           !"https://accounts.google.com".equals(user.getIssuer().toString()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        tx.executeWithoutResult(s->workspace.enter(user,request.getSession()));
        OAuth2AuthorizedClient grant=new HttpSessionOAuth2AuthorizedClientRepository().loadAuthorizedClient("gmail",auth,request);
        if(!user.getSubject().equals(request.getSession().getAttribute("gmail-linked"))||
           grant==null||grant.getAccessToken().getExpiresAt()==null||
           !grant.getAccessToken().getExpiresAt().isAfter(Instant.now())||!auth.getName().equals(grant.getPrincipalName())||!grant.getAccessToken().getScopes().contains(SCOPE))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if(!slots.tryAcquire())throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        try{
            String token=grant.getAccessToken().getTokenValue();
            var list=get("?maxResults=25&q="+encode(QUERY)+(input.page.isBlank()?"":"&pageToken="+encode(input.page)),token);
            var jobs=new ArrayList<Future<Message>>();
            for(var item:list.path("messages")){
                String id=item.path("id").asText();
                if(!id.matches("[0-9a-f]{10,32}"))continue;
                jobs.add(pool.submit(()->parse(get("/"+id+"?format=full&fields="+encode(FIELDS),token))));
            }
            var results=new ArrayList<Message>();
            try{for(var f:jobs)results.add(f.get(15,TimeUnit.SECONDS));}
            finally{for(var f:jobs)f.cancel(true);}
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Results(results,list.path("nextPageToken").asText("")));
        }catch(InterruptedException e){
            Thread.currentThread().interrupt();throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Gmail scan unavailable");}
        finally{slots.release();}
    }
    private final ExecutorService pool=Executors.newFixedThreadPool(6);
    @jakarta.annotation.PreDestroy void stop(){pool.shutdownNow();}
    JsonNode get(String path,String token)throws Exception{
        var req=java.net.http.HttpRequest.newBuilder(URI.create(ROOT+path)).timeout(Duration.ofSeconds(9))
            .header("Authorization","Bearer "+token).GET().build();
        var response=client.send(req,HttpResponse.BodyHandlers.ofByteArray());
        if(response.statusCode()!=200)throw new java.io.IOException("Gmail request failed");
        return mapper.readTree(response.body());
    }
    static String body(JsonNode node,String type){
        if(type.equals(node.path("mimeType").asText())){
            String encoded=node.path("body").path("data").asText("");
            if(!encoded.isBlank())return new String(Base64.getUrlDecoder().decode(encoded),StandardCharsets.UTF_8);
        }
        for(var part:node.path("parts")){
            String t=body(part,type);
            if(!t.isBlank())return t;
        }
        return "";
    }
    static Message parse(JsonNode message){
        var payload=message.path("payload");
        String subject="",from="";
        for(var h:payload.path("headers")){
            if("subject".equalsIgnoreCase(h.path("name").asText()))subject=h.path("value").asText();
            if("from".equalsIgnoreCase(h.path("name").asText()))from=h.path("value").asText();
        }
        String text=body(payload,"text/plain");
        if(text.isBlank()||text.length()<500) {
            String html=body(payload,"text/html");
            if(!html.isBlank())text=text+" "+html;
        }
        return new Message(message.path("id").asText(),Instant.ofEpochMilli(message.path("internalDate").asLong()),
            subject,from,text.substring(0,Math.min(60000,text.length())));
    }
}
