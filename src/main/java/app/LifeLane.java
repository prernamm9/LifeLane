package app;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@SpringBootApplication
@EnableScheduling
public class LifeLane {
    public static void main(String[] args){SpringApplication.run(LifeLane.class,args);}
}

@RestController
@Profile("!worker")
@RequestMapping("/api")
class Dispatcher {
    record Trip(String id,Router.Plan plan,long start,int traffic,boolean priority){}
    record Fix(double lat,double lon,double accuracy,long stamp){}
    record Request(int node,int service,int traffic,boolean priority){}
    final Router router=new Router();
    final JdbcTemplate db;
    final TransactionTemplate tx;
    final ObjectMapper json;
    final Map<String,Fix> fixes=new HashMap<>();

    Dispatcher(JdbcTemplate db,TransactionTemplate tx,ObjectMapper json) throws Exception{
        this.db=db;this.tx=tx;this.json=json;
    }
    static void require(boolean ok){
        if(!ok)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    static long now(){return System.currentTimeMillis();}
    static String uuid(){return UUID.randomUUID().toString();}
    String encode(Object o){
        try{return json.writeValueAsString(o);}catch(Exception e){throw new IllegalStateException(e);}
    }
    Trip decode(String s){
        try{return json.readValue(s,Trip.class);}catch(Exception e){throw new IllegalStateException(e);}
    }
    List<Trip> active(){
        return db.query("select payload from active_trip order by unit_id",(row,i)->decode(row.getString(1)));
    }
    Set<Integer> closed(){
        return new HashSet<>(db.queryForList("select facility from closed_slot",Integer.class));
    }
    void event(String id,String kind){
        db.update("insert into events(id,trip,kind,created) values(?,?,?,?)",uuid(),id,kind,now());
    }
    Router.Plan compute(Request r){
        require(r.node>=0 && r.node<router.points.size() && r.service>=0 && r.service<3 && r.traffic>=0 && r.traffic<3);
        var unavailable=closed();
        Set<Integer> busy=new HashSet<>();
        for(var trip:active()){
            busy.add(trip.plan.unit());unavailable.add(trip.plan.hospital());
        }
        return router.plan(r.node,r.service,r.traffic,r.priority,busy,unavailable);
    }
    @PostMapping("/preview")
    synchronized Map<String,Object> preview(@RequestBody Request r){
        var p=compute(r);
        return p==null?Map.of():Map.of("plan",p);
    }
    @PostMapping("/dispatch")
    synchronized Trip dispatch(@RequestBody Request r){
        return tx.execute(status->{
            var p=compute(r);
            if(p==null)throw new ResponseStatusException(HttpStatus.CONFLICT);
            var trip=new Trip(uuid(),p,now(),r.traffic,r.priority);
            db.update("insert into active_trip values(?,?,?,?)",trip.id,p.unit(),p.hospital(),encode(trip));
            event(trip.id,"assigned");
            return trip;
        });
    }
    @PostMapping(value="/slot",consumes="application/json")
    synchronized void slot(@RequestBody Map<String,Integer> body){
        int h=body.getOrDefault("facility",-1);
        require(h>=0 && h<3);
        if(closed().contains(h))db.update("delete from closed_slot where facility=?",h);
        else db.update("insert into closed_slot values(?)",h);
    }
    @PostMapping("/gps/{id}")
    synchronized void gps(@PathVariable("id") String id,@RequestBody Fix fix){
        if(active().stream().noneMatch(t->t.id.equals(id)))throw new ResponseStatusException(HttpStatus.GONE);
        if(fix.accuracy<0){fixes.remove(id);return;}
        require(Math.abs(fix.lat)<=90 && Math.abs(fix.lon)<=180 && Double.isFinite(fix.accuracy));
        fixes.put(id,new Fix(fix.lat,fix.lon,fix.accuracy,now()));
    }
    @GetMapping("/state")
    synchronized Map<String,Object> state(){
        fixes.values().removeIf(f->now()-f.stamp>20000);
        return Map.of("now",now(),"bases",router.bases,"hospitals",router.facilities,
            "active",active(),"closed",closed(),"gps",Map.copyOf(fixes),
            "done",db.queryForObject("select count(*) from events where kind='completed'",Integer.class));
    }
    @Scheduled(fixedDelay=500)
    synchronized void tick(){
        fixes.values().removeIf(f->now()-f.stamp>20000);
        for(var t:active()){
            if(now()-t.start>=100L*t.plan.total()){
                tx.executeWithoutResult(status->{
                    if(db.update("delete from active_trip where id=?",t.id)==1)event(t.id,"completed");
                });
                fixes.remove(t.id);
            }
        }
    }
}
