<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Governance (SRS §10.4) and geography (§9.1, §11.2):
 *  - system_settings: emergency stop switches for each automated component
 *  - reassessment_requests: a household's right to ask for re-assessment
 *  - fairness_reports: monthly fairness snapshots
 *  - PostgreSQL only: PostGIS geometry columns + GiST, pg_trgm GIN index, fuzzystrmatch
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_settings', function (Blueprint $table) {
            $table->string('key', 60)->primary();
            $table->json('value');
            $table->string('updated_by', 40)->nullable();
            $table->timestamps();
        });

        Schema::create('reassessment_requests', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('household_id', 40)->index();
            $table->string('requested_by', 40)->nullable();
            $table->text('reason');
            $table->enum('status', ['pending', 'resolved', 'rejected'])->default('pending')->index();
            $table->string('resolved_by', 40)->nullable();
            $table->text('resolution')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
            $table->foreign('household_id')->references('id')->on('households');
        });

        Schema::create('fairness_reports', function (Blueprint $table) {
            $table->id();
            $table->char('month', 7)->unique();       // YYYY-MM
            $table->json('data');
            $table->string('generated_by', 40)->nullable();
            $table->timestamps();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('CREATE EXTENSION IF NOT EXISTS postgis');
            DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
            DB::statement('CREATE EXTENSION IF NOT EXISTS fuzzystrmatch');
            DB::statement('ALTER TABLE regions ADD COLUMN geom geometry(Polygon, 4326)');
            DB::statement('CREATE INDEX regions_geom_gist ON regions USING GIST (geom)');
            DB::statement('ALTER TABLE households ADD COLUMN location geometry(Point, 4326)');
            DB::statement('CREATE INDEX households_location_gist ON households USING GIST (location)');
            DB::statement('CREATE INDEX households_name_trgm ON households USING GIN (head_name_norm gin_trgm_ops)');
            // Keep geometry in sync with the JSON polygon / lat-lng the app writes.
            DB::unprepared(<<<'SQL'
                CREATE OR REPLACE FUNCTION regions_sync_geom() RETURNS trigger AS $$
                DECLARE ring text;
                BEGIN
                  IF NEW.polygon IS NULL OR jsonb_array_length(NEW.polygon::jsonb) < 3 THEN
                    NEW.geom := NULL;
                  ELSE
                    SELECT string_agg((p->>1) || ' ' || (p->>0), ',' ORDER BY ord) INTO ring
                      FROM jsonb_array_elements(NEW.polygon::jsonb) WITH ORDINALITY AS t(p, ord);
                    ring := ring || ',' || ((NEW.polygon::jsonb)->0->>1) || ' ' || ((NEW.polygon::jsonb)->0->>0);
                    NEW.geom := ST_SetSRID(ST_GeomFromText('POLYGON((' || ring || '))'), 4326);
                  END IF;
                  RETURN NEW;
                END; $$ LANGUAGE plpgsql;
                CREATE TRIGGER regions_geom BEFORE INSERT OR UPDATE OF polygon ON regions
                  FOR EACH ROW EXECUTE FUNCTION regions_sync_geom();

                CREATE OR REPLACE FUNCTION households_sync_location() RETURNS trigger AS $$
                BEGIN
                  NEW.location := CASE WHEN NEW.lat IS NULL OR NEW.lng IS NULL THEN NULL
                                       ELSE ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326) END;
                  RETURN NEW;
                END; $$ LANGUAGE plpgsql;
                CREATE TRIGGER households_location BEFORE INSERT OR UPDATE OF lat, lng ON households
                  FOR EACH ROW EXECUTE FUNCTION households_sync_location();
            SQL);
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared('DROP TRIGGER IF EXISTS regions_geom ON regions; DROP FUNCTION IF EXISTS regions_sync_geom();
                DROP TRIGGER IF EXISTS households_location ON households; DROP FUNCTION IF EXISTS households_sync_location();');
            DB::statement('DROP INDEX IF EXISTS households_name_trgm');
            DB::statement('ALTER TABLE households DROP COLUMN IF EXISTS location');
            DB::statement('ALTER TABLE regions DROP COLUMN IF EXISTS geom');
        }
        Schema::dropIfExists('fairness_reports');
        Schema::dropIfExists('reassessment_requests');
        Schema::dropIfExists('system_settings');
    }
};
