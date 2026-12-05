<?php

namespace App\Support;

use RuntimeException;

/** A business-rule error rendered as {data:null, error:{code,message,details}}. */
class ApiException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status = 422,
        public readonly array $details = [],
    ) {
        parent::__construct($message);
    }
}
