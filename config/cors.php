<?php

$origins = array_values(array_unique(array_filter([
    rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/'),
    rtrim((string) env('APP_URL', 'http://127.0.0.1:8000'), '/'),
    env('APP_ENV', 'local') === 'local' ? 'http://localhost:5173' : null,
    env('APP_ENV', 'local') === 'local' ? 'http://127.0.0.1:5173' : null,
])));

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $origins,

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['Content-Type', 'X-Requested-With', 'Authorization', 'Accept', 'Origin'],

    'exposed_headers' => ['Content-Disposition'],

    'max_age' => 3600,

    'supports_credentials' => false,
];
