package com.fitora;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Fitora API: a modular monolith. Each backend module lives in {@code com.fitora.<module>}
 * and talks to other modules only through their {@code api} package or {@code events}
 * (see docs/contracts.md).
 */
@SpringBootApplication
public class FitoraApplication {

    public static void main(String[] args) {
        SpringApplication.run(FitoraApplication.class, args);
    }
}
