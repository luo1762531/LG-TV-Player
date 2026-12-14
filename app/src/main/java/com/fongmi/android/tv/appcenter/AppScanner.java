package com.fongmi.android.tv.appcenter;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.text.TextUtils;

import androidx.annotation.NonNull;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Discovers phone or Android TV launcher activities without requesting
 * QUERY_ALL_PACKAGES.
 */
public final class AppScanner {

    private AppScanner() {
    }

    @NonNull
    public static List<AppInfo> scan(@NonNull Context context, boolean leanback) {
        PackageManager manager = context.getPackageManager();
        Intent query = new Intent(Intent.ACTION_MAIN);
        query.addCategory(leanback
                ? Intent.CATEGORY_LEANBACK_LAUNCHER
                : Intent.CATEGORY_LAUNCHER);

        List<ResolveInfo> matches;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            matches = manager.queryIntentActivities(
                    query, PackageManager.ResolveInfoFlags.of(0L));
        } else {
            matches = manager.queryIntentActivities(query, 0);
        }

        Map<String, AppInfo> unique = new LinkedHashMap<>();
        for (ResolveInfo match : matches) {
            if (match.activityInfo == null) continue;
            if (!match.activityInfo.enabled || !match.activityInfo.exported) continue;
            if (match.activityInfo.applicationInfo == null
                    || !match.activityInfo.applicationInfo.enabled) continue;

            String packageName = match.activityInfo.packageName;
            // The TV flavor itself is a launcher app; do not list LG inside its own app center.
            if (context.getPackageName().equals(packageName)) continue;
            String activityName = match.activityInfo.name;
            if (TextUtils.isEmpty(packageName) || TextUtils.isEmpty(activityName)) continue;

            CharSequence title = match.loadLabel(manager);
            if (TextUtils.isEmpty(title)) title = match.activityInfo.loadLabel(manager);
            String label = title == null ? packageName : title.toString().trim();
            if (label.isEmpty()) label = packageName;

            AppInfo app = new AppInfo(packageName, activityName, label, leanback);
            unique.put(app.getComponentKey(), app);
        }

        List<AppInfo> result = new ArrayList<>(unique.values());
        Collator collator = Collator.getInstance(Locale.getDefault());
        result.sort((left, right) -> collator.compare(left.getLabel(), right.getLabel()));
        return Collections.unmodifiableList(result);
    }
}
