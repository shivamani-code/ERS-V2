package com.example.myapplication;

import java.util.HashMap;
import java.util.Map;

// Main-thread only. Replace the pending set on every authoritative server snapshot.
final class RequestQueue {
    private final long start;
    private final Map<String, Long> pending = new HashMap<>();
    private final Map<String, Integer> attempts = new HashMap<>();
    private final Map<String, Long> nextAttempt = new HashMap<>();
    RequestQueue(long start) { this.start = start; }

    void replace(Map<String, Long> current) {
        pending.clear();
        pending.putAll(current);
        attempts.keySet().retainAll(current.keySet());
        nextAttempt.keySet().retainAll(current.keySet());
    }

    String take(long now) {
        String chosen = null;
        long earliest = Long.MAX_VALUE;
        for (Map.Entry<String,Long> entry : pending.entrySet()) {
            String id = entry.getKey();
            long time = entry.getValue();
            // Only requests created during consent. Allow small device/server clock differences.
            if (time < start || time > now + 10000 || now - time > 100000) continue;
            if (attempts.containsKey(id) && now < nextAttempt.getOrDefault(id, Long.MAX_VALUE)) continue;
            if (time < earliest) { earliest = time; chosen = id; }
        }
        if (chosen != null) {
            attempts.put(chosen, attempts.getOrDefault(chosen, 0) + 1);
            nextAttempt.remove(chosen);
        }
        return chosen;
    }

    boolean retryGps(String id, long now) {
        if (id == null || !pending.containsKey(id) || attempts.getOrDefault(id, 0) != 1
                || now - pending.get(id) > 85000) return false;
        nextAttempt.put(id, now + 3000);
        return true;
    }
}