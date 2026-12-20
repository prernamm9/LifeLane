package app;

import java.io.*;
import java.util.*;

public final class Router {
    public record Point(double lat, double lon, boolean signal) {}
    record Edge(int target, int time, boolean arterial) {}
    record Visit(int node, int cost) {}
    public record Leg(int seconds, List<Integer> path, List<Integer> times) {}
    public record Plan(int unit,int hospital,Leg first,Leg second,int baseline) {
        int total(){return first.seconds + second.seconds;}
    }
    final List<Point> points=new ArrayList<>();
    final List<List<Edge>> adj=new ArrayList<>();
    final List<List<Edge>> reverse=new ArrayList<>();
    final int[] bases,facilities;

    public Router() throws IOException {
        try(var in=new BufferedReader(new InputStreamReader(Objects.requireNonNull(
                Router.class.getResourceAsStream("/static/roads.txt"))))){
            int size=Integer.parseInt(in.readLine());
            for(int i=0;i<size;i++){
                var f=in.readLine().split(" ");
                points.add(new Point(Double.parseDouble(f[0]),Double.parseDouble(f[1]),f[2].equals("1")));
                adj.add(new ArrayList<>());reverse.add(new ArrayList<>());
            }
            String row;
            while((row=in.readLine())!=null){
                var f=row.split(" ");
                int a=Integer.parseInt(f[0]), b=Integer.parseInt(f[1]), speed=Integer.parseInt(f[2]);
                double meters=distance(points.get(a),points.get(b));
                int time=Math.max(1,(int)Math.round(meters*3.6/speed));
                adj.get(a).add(new Edge(b,time,speed==40));
                reverse.get(b).add(new Edge(a,time,speed==40));
            }
        }
        bases=new int[]{nearest(18.964,72.815),nearest(19.061,72.836),nearest(19.174,72.847),nearest(19.146,72.941)};
        facilities=new int[]{nearest(19.014,72.845),nearest(19.111,72.865),nearest(19.086,72.912)};
    }
    static double distance(Point a,Point b){
        return Math.hypot((a.lat-b.lat)*111200,(a.lon-b.lon)*105200);
    }
    int nearest(double lat,double lon){
        var p=new Point(lat,lon,false);
        int best=0;
        for(int i=1;i<points.size();i++)
            if(distance(points.get(i),p)<distance(points.get(best),p)) best=i;
        return best;
    }
    // Fixed origins use forward trees. Fixed destinations use reversed edges,
    // charging the original edge destination for signal and congestion costs.
    record Key(int root,int mode,boolean priority,boolean backward){}
    record Tree(int[] costs,int[] prev){}
    final Map<Key,Tree> trees=new LinkedHashMap<>(20,.75f,true){
        protected boolean removeEldestEntry(Map.Entry<Key,Tree> entry){return size()>16;}
    };
    Tree build(Key k){
        int n=points.size();
        int[] costs=new int[n], prev=new int[n];
        Arrays.fill(costs,Integer.MAX_VALUE);
        var queue=new PriorityQueue<Visit>(Comparator.comparingInt(Visit::cost).thenComparingInt(Visit::node));
        queue.add(new Visit(k.root,0));
        costs[k.root]=0;
        var graph=k.backward?reverse:adj;
        while(!queue.isEmpty()){
            Visit cur=queue.remove();
            if(cur.cost!=costs[cur.node])continue;
            for(Edge road:graph.get(cur.node)){
                int next=road.target;
                Point point=points.get(k.backward?cur.node:next);
                int factor=k.mode==1 && road.arterial ? 3 : k.mode==2 && point.lon>72.90 ? 2 : 1;
                int alt=cur.cost+road.time*factor+(point.signal?(k.priority?4:32):0);
                if(alt<costs[next]){
                    costs[next]=alt;
                    prev[next]=cur.node;
                    queue.add(new Visit(next,alt));
                }
            }
        }
        return new Tree(costs,prev);
    }
    synchronized Leg route(int from,int to,int mode,boolean priority,boolean backward){
        int source=backward?to:from, target=backward?from:to;
        Tree tree=trees.computeIfAbsent(new Key(source,mode,priority,backward),this::build);
        int total=tree.costs[target];
        if(total==Integer.MAX_VALUE)throw new IllegalStateException("Unreachable");
        var path=new LinkedList<Integer>();
        var times=new LinkedList<Integer>();
        for(int v=target;;v=tree.prev[v]){
            if(backward){path.addLast(v);times.addLast(total-tree.costs[v]);}
            else{path.addFirst(v);times.addFirst(tree.costs[v]);}
            if(v==source)break;
        }
        return new Leg(total,path,times);
    }
    Plan plan(int point,int service,int traffic,boolean priority,Set<Integer> busy,Set<Integer> unavailable){
        int unit=-1,hospital=-1;
        Leg pickup=null, drop=null;
        for(int u=0;u<bases.length;u++){
            if(busy.contains(u))continue;
            var leg=route(bases[u],point,traffic,priority,false);
            if(pickup==null || leg.seconds<pickup.seconds){pickup=leg;unit=u;}
        }
        for(int h=0;h<facilities.length;h++){
            if(unavailable.contains(h) || service!=0 && h!=service)continue;
            var leg=route(point,facilities[h],traffic,priority,true);
            if(drop==null || leg.seconds<drop.seconds){drop=leg;hospital=h;}
        }
        if(unit<0 || hospital<0)return null;
        int normal=priority?route(bases[unit],point,traffic,false,false).seconds+
                route(point,facilities[hospital],traffic,false,true).seconds:pickup.seconds+drop.seconds;
        return new Plan(unit,hospital,pickup,drop,normal);
    }
    public static void main(String[] args)throws Exception{
        var r=new Router();
        for(int i=0;i<3;i++){
            Leg forward=r.route(r.bases[i],r.facilities[i],i,true,false);
            Leg back=r.route(r.bases[i],r.facilities[i],i,true,true);
            if(forward.seconds!=back.seconds || back.times.getFirst()!=0 ||
               back.times.getLast()!=back.seconds)throw new AssertionError();
        }
        r.trees.clear();
        var random=new Random(42);
        var timings=new long[500];
        int savings=0;
        for(int i=-50;i<timings.length;i++){
            int point=random.nextInt(r.points.size());
            long start=System.nanoTime();
            var p=r.plan(point,0,1,true,Set.of(),Set.of());
            if(p.total()>p.baseline || p.first.path.getLast()!=point || p.second.path.getFirst()!=point)
                throw new AssertionError();
            if(i>=0){timings[i]=System.nanoTime()-start;savings+=p.baseline-p.total();}
        }
        Arrays.sort(timings);
        System.out.printf(Locale.ROOT,"Nodes %d | edges %d | 500 plans | p50 %.3f ms | p95 %.3f ms | mean modelled difference %.1f s%n",
            r.points.size(),r.adj.stream().mapToInt(List::size).sum(),timings[249]/1e6,timings[474]/1e6,savings/500.0);
    }
}
