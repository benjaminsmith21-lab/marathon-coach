package com.hardyards.haptics;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * In-app vibration that doesn't depend on the phone-wide "Touch feedback" setting.
 * Android files vibrations with no stated purpose under touch feedback, so turning that off
 * silences them. These are classed as media vibration, which has its own setting.
 */
@CapacitorPlugin(name = "HyHaptics")
public class HyHapticsPlugin extends Plugin {

    private Vibrator vibrator() {
        Context c = getContext();
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager m = (VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return m != null ? m.getDefaultVibrator() : null;
        }
        return (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod
    public void vibrate(PluginCall call) {
        int ms = Math.max(1, Math.min(2000, call.getInt("duration", 12)));
        int amp = call.getInt("amplitude", -1);
        Vibrator v = vibrator();
        if (v == null || !v.hasVibrator()) { call.resolve(); return; }
        int a = (amp > 0 && amp <= 255 && v.hasAmplitudeControl()) ? amp : VibrationEffect.DEFAULT_AMPLITUDE;
        VibrationEffect e = VibrationEffect.createOneShot(ms, a);
        if (Build.VERSION.SDK_INT >= 33) {
            v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA));
        } else {
            v.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
        }
        call.resolve();
    }
}
