package com.fongmi.android.tv.appcenter;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import androidx.annotation.NonNull;

/**
 * Cleans app-center preferences only after a package is fully uninstalled.
 * Package updates are intentionally excluded so favorites and hidden state survive.
 */
public final class AppCatalogReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(@NonNull Context context, @NonNull Intent intent) {
        if (!Intent.ACTION_PACKAGE_FULLY_REMOVED.equals(intent.getAction())) return;
        Uri data = intent.getData();
        if (data == null) return;
        String packageName = data.getSchemeSpecificPart();
        if (packageName == null || packageName.isEmpty()) return;
        new AppCenterPreferences(context).removePackage(packageName);
    }
}
