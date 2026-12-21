package com.example.myapplication;
import java.util.Map;

public class RequestQueueTest {
    public static void main(String[] args) {
        RequestQueue q = new RequestQueue(1000);
        q.replace(Map.of("before",999L,"clockSkew",3010L,"future",20000L));
        assert "clockSkew".equals(q.take(3000));
        assert q.take(3000)==null;
        // Snapshot arrives while a location fix is in progress.
        q.replace(Map.of("clockSkew",3010L,"waiting",3500L));
        assert q.retryGps("clockSkew",4000);
        assert "waiting".equals(q.take(4000));
        assert q.take(6999)==null;
        assert "clockSkew".equals(q.take(7000));
        assert !q.retryGps("clockSkew",7100);
        assert q.take(8000)==null;
        q.replace(Map.of("gone",8100L));
        assert "gone".equals(q.take(8200));
        assert q.retryGps("gone",8300);
        q.replace(Map.of());
        assert q.take(12000)==null;
        assert !q.retryGps(null,12000);
        q.replace(Map.of("expired",2000L));
        assert q.take(102001)==null;
        System.out.println("PASS consent, clock skew, pending while busy, duplicate suppression, GPS retry, cancellation and expiry");
    }
}