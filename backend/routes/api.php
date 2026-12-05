<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AidController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CoverageController;
use App\Http\Controllers\DistributionController;
use App\Http\Controllers\DuplicateController;
use App\Http\Controllers\GovernanceController;
use App\Http\Controllers\HouseholdController;
use App\Http\Controllers\LookupController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PriorityController;
use App\Http\Controllers\ReportController;
use Illuminate\Support\Facades\Route;

/*
| ADL API v1 — every route is under /api/v1 and answers { data, meta, error }.
| Role names: sys_admin, org_admin, manager, reviewer, field, distribution, viewer.
| Permission matrix: SRS §9.4.
*/

Route::prefix('v1')->group(function () {

    // ---- public landing page: aggregate totals only ----
    Route::get('public/stats', [ReportController::class, 'publicStats'])->middleware('throttle:api');

    // ---- auth (public) ----
    Route::middleware('throttle:login')->group(function () {
        Route::post('auth/login', [AuthController::class, 'login']);
        Route::post('auth/refresh', [AuthController::class, 'refresh']);
        Route::post('auth/set-password', [AdminController::class, 'setPassword']);
        Route::post('auth/reset-password', [AdminController::class, 'setPassword']);
        Route::post('auth/forgot-password', [AdminController::class, 'forgotPassword']);
    });

    Route::middleware(['auth:sanctum', 'active', 'throttle:api'])->group(function () {

        // ---- session & lookups (everyone) ----
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('lookups', LookupController::class);
        Route::get('regions', [CoverageController::class, 'regions']);
        Route::get('regions/locate', [CoverageController::class, 'locate']);
        Route::get('regions/{id}/geojson', [CoverageController::class, 'geojson']);
        Route::get('reports/dashboard', [ReportController::class, 'dashboard']);

        // ---- households: read ----
        Route::middleware('role:sys_admin,org_admin,manager,reviewer,field,distribution')->group(function () {
            Route::get('households', [HouseholdController::class, 'index']);
            Route::get('households/{id}', [HouseholdController::class, 'show']);
            Route::get('households/{id}/aid', [HouseholdController::class, 'aid']);
            Route::get('households/{id}/audit', [HouseholdController::class, 'audit']);
            Route::get('aid-records', [AidController::class, 'index']);
        });

        // ---- households: write ----
        Route::middleware('role:sys_admin,org_admin,reviewer,field')->group(function () {
            Route::post('households/check-duplicate', [HouseholdController::class, 'checkDuplicate']);
            Route::post('households', [HouseholdController::class, 'store']);
            Route::patch('households/{id}', [HouseholdController::class, 'update']);
            Route::post('households/{id}/members', [HouseholdController::class, 'addMember']);
            Route::delete('households/{id}/members/{memberId}', [HouseholdController::class, 'removeMember']);
            Route::post('households/{id}/needs', [HouseholdController::class, 'addNeed']);
        });
        Route::post('households/import', [HouseholdController::class, 'import'])->middleware('role:sys_admin,org_admin');

        // ---- aid records ----
        Route::post('aid-records', [AidController::class, 'store'])->middleware('role:sys_admin,org_admin,reviewer,field,distribution');
        Route::post('aid-records/{id}/cancel', [AidController::class, 'cancel'])->middleware('role:sys_admin,org_admin,manager,reviewer');

        // ---- distributions & appointments ----
        Route::middleware('role:sys_admin,org_admin,manager,distribution')->group(function () {
            Route::get('distributions', [DistributionController::class, 'index']);
            Route::get('distributions/{id}', [DistributionController::class, 'show']);
        });
        Route::middleware('role:sys_admin,org_admin,manager')->group(function () {
            Route::post('distributions', [DistributionController::class, 'store']);
            Route::get('distributions/{id}/suggested', [DistributionController::class, 'suggested']);
            Route::post('distributions/{id}/schedule', [DistributionController::class, 'schedule']);
            Route::post('distributions/{id}/approve', [DistributionController::class, 'approve']);
            Route::patch('distributions/{id}', [DistributionController::class, 'update']);
        });
        Route::middleware('role:sys_admin,org_admin,distribution')->group(function () {
            Route::get('distributions/{id}/today', [DistributionController::class, 'today']);
            Route::post('distributions/{id}/attend', [DistributionController::class, 'attendByCode']);
            Route::post('distributions/{id}/close', [DistributionController::class, 'close']);
            Route::post('appointments/{id}/attend', [DistributionController::class, 'attend']);
            Route::post('appointments/{id}/missed', [DistributionController::class, 'missed']);
        });

        // ---- duplicates (reviewer decisions only) ----
        Route::middleware('role:sys_admin,reviewer')->group(function () {
            Route::get('duplicates', [DuplicateController::class, 'index']);
            Route::post('duplicates/scan', [DuplicateController::class, 'scan']);
            Route::get('duplicates/{id}', [DuplicateController::class, 'show']);
            Route::post('duplicates/{id}/merge', [DuplicateController::class, 'merge']);
            Route::post('duplicates/{id}/reject', [DuplicateController::class, 'reject']);
        });

        // ---- priority ----
        Route::middleware('role:sys_admin,org_admin,manager,reviewer,field')->group(function () {
            Route::get('priority', [PriorityController::class, 'index']);
            Route::get('households/{id}/priority', [PriorityController::class, 'show']);
        });
        Route::middleware('role:sys_admin,reviewer')->group(function () {
            Route::post('households/{id}/priority/override', [PriorityController::class, 'override']);
            Route::delete('households/{id}/priority/override', [PriorityController::class, 'clearOverride']);
            Route::get('priority/overrides', [PriorityController::class, 'overrides']);
        });
        Route::get('admin/priority-weights', [PriorityController::class, 'weights'])->middleware('role:sys_admin,reviewer,manager');
        Route::post('admin/priority-weights', [PriorityController::class, 'saveWeights'])->middleware('role:sys_admin');

        // ---- coverage map (aggregated; no household-level data) ----
        Route::get('coverage', [CoverageController::class, 'index'])->middleware('role:sys_admin,org_admin,manager,reviewer,field,viewer');

        // ---- notifications ----
        Route::middleware('role:sys_admin,org_admin,manager')->group(function () {
            Route::get('notifications', [NotificationController::class, 'index']);
            Route::post('notifications/send', [NotificationController::class, 'send']);
            Route::get('notification-templates', [NotificationController::class, 'templates']);
            Route::put('notification-templates/{id}', [NotificationController::class, 'saveTemplate']);
            Route::post('notification-templates', [NotificationController::class, 'createTemplate']);
            Route::post('notifications/{id}/resend', [NotificationController::class, 'resend']);
        });

        // ---- governance (SRS §10.4, NFR-08) ----
        Route::post('households/{id}/reassessment', [GovernanceController::class, 'requestReassessment'])
            ->middleware('role:sys_admin,org_admin,manager,reviewer,field');
        Route::get('reassessments', [GovernanceController::class, 'reassessments'])->middleware('role:sys_admin,org_admin,reviewer');
        Route::post('reassessments/{id}/resolve', [GovernanceController::class, 'resolveReassessment'])->middleware('role:sys_admin,reviewer');
        Route::get('reports/fairness', [GovernanceController::class, 'fairness'])->middleware('role:sys_admin,org_admin,manager,reviewer');
        Route::post('reports/fairness', [GovernanceController::class, 'generateFairness'])->middleware('role:sys_admin');
        Route::delete('households/{id}', [GovernanceController::class, 'erase'])->middleware('role:sys_admin,org_admin');
        Route::get('admin/automation', [GovernanceController::class, 'automation'])->middleware('role:sys_admin');
        Route::put('admin/automation', [GovernanceController::class, 'setAutomation'])->middleware('role:sys_admin');

        // ---- reports ----
        Route::get('reports/export', [ReportController::class, 'export'])->middleware('role:sys_admin,org_admin,manager,reviewer');

        // ---- administration ----
        Route::middleware('role:sys_admin')->group(function () {
            Route::get('admin/overview', [AdminController::class, 'overview']);
            Route::get('organizations', [AdminController::class, 'organizations']);
            Route::post('organizations', [AdminController::class, 'storeOrganization']);
            Route::patch('organizations/{id}', [AdminController::class, 'updateOrganization']);
            Route::post('organizations/{id}/toggle', [AdminController::class, 'toggleOrganization']);
            Route::post('regions', [CoverageController::class, 'storeRegion']);
            Route::patch('regions/{id}', [CoverageController::class, 'updateRegion']);
        });
        Route::middleware('role:sys_admin,org_admin')->group(function () {
            Route::get('users', [AdminController::class, 'users']);
            Route::post('users', [AdminController::class, 'storeUser']);
            Route::patch('users/{id}', [AdminController::class, 'updateUser']);
            Route::get('audit-logs', [AdminController::class, 'audit']);
        });
    });
});
