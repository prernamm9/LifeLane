package app;

import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:dispatchtest")
class DispatchTest {
    @Autowired Dispatcher service;

    @Test void priorityCannotIncreaseCost(){
        Router r=service.router;
        for(int point=0;point<r.points.size();point+=4093){
            var p=r.plan(point,1,1,true,Set.of(),Set.of());
            assertTrue(p.total()<=p.baseline());
            assertEquals(1,p.hospital());
            assertEquals(point,p.first().path().getLast().intValue());
        }
    }

    @Test void competingDispatches() throws Exception{
        try(var pool=Executors.newFixedThreadPool(8)){
            List<Callable<Integer>> calls=new ArrayList<>();
            for(int i=0;i<40;i++)calls.add(()->{
                try{service.dispatch(new Dispatcher.Request(212,1,1,true));return 1;}
                catch(ResponseStatusException e){assertEquals(409,e.getStatusCode().value());return 0;}
            });
            int wins=0;
            for(var f:pool.invokeAll(calls))wins+=f.get();
            assertEquals(1,wins);
        }
    }
}
