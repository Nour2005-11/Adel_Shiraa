<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Password reset / account activation e-mail (US-02, forgot password).
 * Links point to the frontend: /reset-password or /activate-account ?token=&email=
 */
class AccountLink extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $token, public string $kind = 'reset') {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $page = $this->kind === 'invite' ? 'activate-account' : 'reset-password';
        $url = config('adl.frontend_url')."/{$page}?".http_build_query(['token' => $this->token, 'email' => $notifiable->email]);
        $minutes = config('auth.passwords.users.expire', 60);

        return $this->kind === 'invite'
            ? (new MailMessage)
                ->subject('عَدل — دعوة لتفعيل حسابك')
                ->greeting("مرحبًا {$notifiable->name}")
                ->line('تمت إضافتك إلى منظومة عَدل لتنسيق المساعدات الإنسانية.')
                ->action('تفعيل الحساب وتعيين كلمة المرور', $url)
                ->line("ينتهي الرابط خلال {$minutes} دقيقة. إن لم تكن تتوقع هذه الرسالة فتجاهلها.")
            : (new MailMessage)
                ->subject('عَدل — إعادة تعيين كلمة المرور')
                ->greeting("مرحبًا {$notifiable->name}")
                ->line('وصلنا طلب لإعادة تعيين كلمة المرور لحسابك.')
                ->action('تعيين كلمة مرور جديدة', $url)
                ->line("ينتهي الرابط خلال {$minutes} دقيقة. إن لم تطلب ذلك فتجاهل الرسالة؛ كلمة مرورك لم تتغير.");
    }
}
