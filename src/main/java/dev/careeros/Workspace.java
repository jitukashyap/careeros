package dev.careeros;

import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import jakarta.servlet.http.HttpSession;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class Workspace {
    final JdbcTemplate db;
    Workspace(JdbcTemplate db){this.db=db;}

    // Every caller must already hold an application transaction. The binding dies at commit.
    UUID enter(OidcUser user,HttpSession session){
        UUID owner=db.queryForObject("select resolve_member(?,?,null,false)",UUID.class,
            user.getIssuer().toString(),user.getSubject());
        if(owner==null || !owner.equals(session.getAttribute("workspace")))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        bind(owner);
        db.queryForList("select pg_advisory_xact_lock(hashtextextended(?,0))",owner.toString());
        if(db.queryForList("select owner from member where owner=?",owner).isEmpty())
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return owner;
    }
    void bind(UUID owner){
        db.queryForObject("select set_config('app.owner',?,true)",String.class,owner.toString());
    }
    boolean replay(UUID owner,UUID key,String path,byte[] payload) {
        try {
            var md=MessageDigest.getInstance("SHA-256");
            md.update(path.getBytes(StandardCharsets.UTF_8));
            String digest=HexFormat.of().formatHex(md.digest(payload));
            int count=db.update("insert into receipt(owner,intent,digest) values(?,?,?) on conflict do nothing",owner,key,digest);
            if(count==1)return false;
            if(!digest.equals(db.queryForObject("select digest from receipt where intent=?",String.class,key)))
                throw new ResponseStatusException(HttpStatus.CONFLICT);
            return true;
        } catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
}
