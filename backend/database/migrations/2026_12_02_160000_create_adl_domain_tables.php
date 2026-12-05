<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * ADL domain tables (SRS §9.2): households, members, needs, aid, distributions,
 * appointments, duplicates, priority weights, messaging and the append-only audit log.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('aid_types', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('name');
            $table->string('name_en')->nullable();
            $table->string('unit');
            $table->string('color', 9)->nullable();
            $table->unsignedSmallInteger('min_interval_days')->default(30);
            $table->timestamps();
        });

        Schema::create('households', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('head_name');
            $table->string('head_name_norm')->index();                   // normalized Arabic (FR-08)
            $table->text('national_id')->nullable();                     // encrypted (NFR-02)
            $table->char('national_id_hash', 64)->nullable()->index();   // HMAC for exact lookup
            $table->text('phone')->nullable();                           // encrypted
            $table->char('phone_hash', 64)->nullable()->index();
            $table->enum('gender', ['male', 'female'])->nullable();
            $table->date('birth_date')->nullable();
            $table->string('region_id', 40)->index();
            $table->string('address')->nullable();
            $table->decimal('lat', 10, 6)->nullable();
            $table->decimal('lng', 10, 6)->nullable();
            $table->unsignedTinyInteger('members_count')->default(1);
            $table->unsignedTinyInteger('children')->default(0);   // under 5
            $table->unsignedTinyInteger('elderly')->default(0);    // over 60
            $table->unsignedTinyInteger('disabled')->default(0);
            $table->unsignedTinyInteger('pregnant')->default(0);   // pregnant / nursing
            $table->unsignedTinyInteger('chronic')->default(0);
            $table->enum('housing', ['tent', 'displaced_host', 'rented_damaged', 'owned_safe'])->default('owned_safe');
            $table->unsignedInteger('income')->default(0);
            $table->boolean('female_head')->default(false);
            $table->boolean('father_orphaned')->default(false);
            $table->json('needs')->nullable();                     // ["food","water",...]
            $table->unsignedTinyInteger('severity')->default(3);   // 1..5
            $table->timestamp('last_aid_date')->nullable();
            $table->timestamp('consent_at')->nullable();           // NFR-07
            $table->unsignedTinyInteger('priority_score')->default(0)->index();
            $table->json('factors')->nullable();                   // breakdown (FR-22)
            $table->unsignedInteger('weights_version')->nullable();
            $table->json('override')->nullable();                  // {score,reason,by,at,expiresAt} (FR-24)
            $table->enum('status', ['active', 'merged', 'archived', 'erased'])->default('active')->index();
            $table->timestamp('erased_at')->nullable();
            $table->string('merged_into', 40)->nullable();
            $table->string('created_by', 40)->nullable();
            $table->string('org_id', 40)->nullable();
            $table->timestamps();
            $table->foreign('region_id')->references('id')->on('regions');
        });

        Schema::create('household_members', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('household_id', 40)->index();
            $table->string('name');
            $table->unsignedTinyInteger('age')->nullable();
            $table->enum('gender', ['male', 'female'])->nullable();
            $table->string('relation')->nullable();
            $table->boolean('disability')->default(false);
            $table->boolean('chronic_illness')->default(false);
            $table->boolean('pregnant_or_nursing')->default(false);
            $table->timestamps();
            $table->foreign('household_id')->references('id')->on('households')->cascadeOnDelete();
        });

        Schema::create('needs', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('household_id', 40)->index();
            $table->enum('category', ['food', 'health', 'shelter', 'water', 'cash', 'education', 'hygiene']);
            $table->unsignedTinyInteger('severity');
            $table->text('notes')->nullable();
            $table->timestamp('assessed_at')->nullable();
            $table->timestamps();
            $table->foreign('household_id')->references('id')->on('households')->cascadeOnDelete();
        });

        Schema::create('distributions', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('title');
            $table->string('org_id', 40)->index();
            $table->string('aid_type_id', 40);
            $table->unsignedInteger('quantity');
            $table->string('unit');
            $table->string('location');
            $table->json('region_ids');
            $table->date('date')->index();
            $table->char('start_time', 5)->default('09:00');
            $table->char('end_time', 5)->default('15:00');
            $table->unsignedSmallInteger('slot_minutes')->default(30);
            $table->unsignedSmallInteger('slot_capacity')->default(25);
            $table->unsignedInteger('per_household')->default(1);
            $table->enum('status', ['draft', 'scheduled', 'running', 'done', 'cancelled'])->default('draft');
            $table->timestamp('schedule_approved_at')->nullable();
            $table->string('created_by', 40)->nullable();
            $table->timestamps();
            $table->foreign('org_id')->references('id')->on('organizations');
            $table->foreign('aid_type_id')->references('id')->on('aid_types');
        });

        Schema::create('distribution_periods', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('distribution_id', 40)->index();
            $table->char('from', 5);
            $table->char('to', 5);
            $table->unsignedSmallInteger('capacity');
            $table->foreign('distribution_id')->references('id')->on('distributions')->cascadeOnDelete();
        });

        Schema::create('appointments', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('distribution_id', 40)->index();
            $table->string('period_id', 40)->nullable()->index();
            $table->string('household_id', 40)->index();
            $table->string('code', 12)->index();
            $table->enum('status', ['scheduled', 'attended', 'missed', 'waitlisted'])->default('scheduled');
            $table->timestamp('attended_at')->nullable();
            $table->timestamp('reminded_at')->nullable();
            $table->timestamps();
            $table->unique(['distribution_id', 'household_id']);
            $table->foreign('distribution_id')->references('id')->on('distributions')->cascadeOnDelete();
            $table->foreign('household_id')->references('id')->on('households');
        });

        Schema::create('aid_records', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('household_id', 40);
            $table->string('org_id', 40);
            $table->string('aid_type_id', 40);
            $table->string('distribution_id', 40)->nullable();
            $table->decimal('quantity', 12, 2);
            $table->string('unit');
            $table->timestamp('delivered_at');
            $table->string('delivered_by', 40)->nullable();
            $table->enum('status', ['delivered', 'cancelled'])->default('delivered');
            $table->text('cancel_reason')->nullable();
            $table->string('cancelled_by', 40)->nullable();
            $table->timestamps();
            $table->index(['household_id', 'aid_type_id', 'delivered_at']);
            $table->foreign('household_id')->references('id')->on('households');
            $table->foreign('org_id')->references('id')->on('organizations');
            $table->foreign('aid_type_id')->references('id')->on('aid_types');
        });

        Schema::create('duplicate_candidates', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('household_a', 40);   // always a < b (unique pair)
            $table->string('household_b', 40);
            $table->unsignedTinyInteger('score');
            $table->json('reasons');
            $table->enum('status', ['pending', 'merged', 'rejected'])->default('pending')->index();
            $table->string('reviewed_by', 40)->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('decision_note')->nullable();
            $table->timestamps();
            $table->unique(['household_a', 'household_b']);
        });

        Schema::create('priority_weights', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('version')->unique();
            $table->json('weights');
            $table->boolean('active')->default(false);
            $table->string('created_by', 40)->nullable();
            $table->timestamps();
        });

        Schema::create('message_templates', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('name');
            $table->enum('channel', ['sms', 'whatsapp'])->default('sms');
            $table->text('body');
            $table->json('variables')->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('sms_messages', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('household_id', 40)->nullable()->index();
            $table->string('distribution_id', 40)->nullable()->index();
            $table->string('template_id', 40)->nullable();
            $table->string('channel', 20)->default('sms');
            $table->text('phone');                   // encrypted
            $table->text('body');
            $table->enum('status', ['queued', 'sent', 'failed'])->default('queued');
            $table->string('provider', 30)->default('mock');
            $table->string('provider_ref')->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->string('actor_id', 40)->nullable()->index();
            $table->string('actor_name')->nullable();
            $table->string('role', 20)->nullable();
            $table->string('org_id', 40)->nullable()->index();
            $table->string('action', 60);
            $table->string('entity', 40)->index();
            $table->string('entity_id', 40)->nullable()->index();
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->text('reason')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        // NFR-18: the audit log is append-only at the database level too.
        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            DB::unprepared("CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only'");
            DB::unprepared("CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only'");
        }
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared("CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS \$\$
                BEGIN RAISE EXCEPTION 'audit_logs is append-only'; END; \$\$ LANGUAGE plpgsql");
            DB::unprepared('CREATE TRIGGER audit_logs_no_change BEFORE UPDATE OR DELETE ON audit_logs
                FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only()');
            DB::unprepared('CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs
                FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_append_only()');
        }
    }

    public function down(): void
    {
        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_update');
            DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_delete');
        }
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_change ON audit_logs');
            DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_truncate ON audit_logs');
            DB::unprepared('DROP FUNCTION IF EXISTS audit_logs_append_only()');
        }
        foreach (['audit_logs', 'sms_messages', 'message_templates', 'priority_weights', 'duplicate_candidates',
            'aid_records', 'appointments', 'distribution_periods', 'distributions', 'needs',
            'household_members', 'households', 'aid_types'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
