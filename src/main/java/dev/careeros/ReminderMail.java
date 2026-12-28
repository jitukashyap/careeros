package dev.careeros;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
@ConditionalOnProperty(name="career.email",havingValue="true")
class ReminderMail {
    private final Workspace scope;
    private final TransactionTemplate tx;
    private final JavaMailSender mail;
    private final String from;
    ReminderMail(Workspace scope,TransactionTemplate tx,JavaMailSender mail,@Value("${career.from}") String from){
        this.scope=scope; this.tx=tx; this.mail=mail; this.from=from;
    }
    record Claim(UUID owner,UUID id,int version,String email){}
    @Scheduled(fixedDelay=30000)
    void sendDue(){
        for(int i=0;i<20;i++){
            var results=scope.db.query("select * from claim_mail()",(rs,n)->new Claim(
              rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getInt(3),rs.getString(4)));
            if(results.isEmpty())return;
            Claim c=results.getFirst();
            // An uncertain delivery cannot be retried automatically with plain SMTP.
            tx.executeWithoutResult(status->{
                scope.bind(c.owner);
                if(scope.db.queryForList("""
                    select id from reminder where id=? and version=? and not done
                    and delivery='claimed' and exists (select 1 from member where mail_from<=reminder.due) for update
                    """,c.id,c.version).isEmpty())return;
                SimpleMailMessage msg=new SimpleMailMessage();
                msg.setFrom(from);msg.setTo(c.email);msg.setSubject("CareerOS reminder");
                msg.setText("You have a follow-up due. Open your CareerOS workspace for details.");
                String outcome;
                try{mail.send(msg);outcome="sent";}catch(org.springframework.mail.MailException ex){outcome="uncertain";}
                scope.db.update("update reminder set delivery=? where id=? and version=?",outcome,c.id,c.version);
            });
        }
    }
}
