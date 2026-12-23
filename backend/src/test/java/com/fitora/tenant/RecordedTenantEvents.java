package com.fitora.tenant;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import com.fitora.tenant.events.TenantRegisteredEvent;
import com.fitora.tenant.events.TenantStatusChangedEvent;

/** Test-only listener: the tenant events published while the app runs, in order. */
@Component
public class RecordedTenantEvents {

    private final List<Object> events = new CopyOnWriteArrayList<>();

    @EventListener
    void on(TenantRegisteredEvent event) {
        events.add(event);
    }

    @EventListener
    void on(TenantStatusChangedEvent event) {
        events.add(event);
    }

    public <T> List<T> of(Class<T> type) {
        return events.stream().filter(type::isInstance).map(type::cast).toList();
    }

    public void clear() {
        events.clear();
    }
}
