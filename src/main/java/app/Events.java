package app;

import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

@Component
@Profile("cluster & !worker")
class Publisher {
    final JdbcTemplate db;
    final KafkaTemplate<String,String> kafka;
    Publisher(JdbcTemplate db,KafkaTemplate<String,String> kafka){this.db=db;this.kafka=kafka;}

    @Scheduled(fixedDelay=2000)
    void relay() throws Exception {
        var rows=db.queryForList("select id,trip,kind from events where sent=false order by created,id limit 30");
        for(var row:rows){
            String id=row.get("id").toString();
            kafka.send("trip-events",row.get("trip").toString(),row.get("kind")+":"+id).get(20,TimeUnit.SECONDS);
            db.update("update events set sent=true where id=?",id);
        }
    }
}

@RestController
@Profile("worker")
class Metrics {
    final StringRedisTemplate cache;
    Metrics(StringRedisTemplate cache){this.cache=cache;}
    @KafkaListener(topics="trip-events")
    void consume(String message){
        var parts=message.split(":",2);
        if(parts.length==2 && Set.of("assigned","completed").contains(parts[0]))
            cache.opsForSet().add("events:"+parts[0],parts[1]);
    }
    @GetMapping("/metrics/trips")
    Map<String,Long> counts(){
        return Map.of("assigned",cache.opsForSet().size("events:assigned"),
                "completed",cache.opsForSet().size("events:completed"));
    }
}
