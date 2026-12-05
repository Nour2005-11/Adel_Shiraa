<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Core reference tables: organizations, regions, users and their scopes (SRS §9.2).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('organizations', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('name');
            $table->string('name_en')->nullable();
            $table->string('type')->nullable();
            $table->enum('status', ['active', 'suspended'])->default('active');
            $table->date('since')->nullable();
            $table->timestamps();
        });

        Schema::create('regions', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('parent_id', 40)->nullable()->index();
            $table->string('name');
            $table->string('name_en')->nullable();
            $table->string('governorate')->nullable();
            $table->enum('level', ['governorate', 'area', 'neighborhood'])->default('area');
            $table->decimal('center_lat', 10, 6)->nullable();
            $table->decimal('center_lng', 10, 6)->nullable();
            $table->json('polygon')->nullable();          // [[lat,lng], ...]
            $table->unsignedTinyInteger('target_coverage')->default(70);
            $table->timestamps();
        });

        Schema::create('organization_region', function (Blueprint $table) {
            $table->string('organization_id', 40);
            $table->string('region_id', 40);
            $table->primary(['organization_id', 'region_id']);
            $table->foreign('organization_id')->references('id')->on('organizations')->cascadeOnDelete();
            $table->foreign('region_id')->references('id')->on('regions')->cascadeOnDelete();
        });

        Schema::create('users', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('org_id', 40)->nullable()->index();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('phone')->nullable();
            $table->string('password');
            $table->enum('role', ['sys_admin', 'org_admin', 'manager', 'reviewer', 'field', 'distribution', 'viewer']);
            $table->enum('status', ['active', 'invited', 'disabled'])->default('active');
            $table->unsignedTinyInteger('failed_attempts')->default(0);
            $table->timestamp('locked_until')->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->rememberToken();
            $table->timestamps();
            $table->foreign('org_id')->references('id')->on('organizations')->nullOnDelete();
        });

        Schema::create('user_regions', function (Blueprint $table) {
            $table->string('user_id', 40);
            $table->string('region_id', 40);
            $table->primary(['user_id', 'region_id']);
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('region_id')->references('id')->on('regions')->cascadeOnDelete();
        });

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('user_id', 40)->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('user_regions');
        Schema::dropIfExists('users');
        Schema::dropIfExists('organization_region');
        Schema::dropIfExists('regions');
        Schema::dropIfExists('organizations');
    }
};
