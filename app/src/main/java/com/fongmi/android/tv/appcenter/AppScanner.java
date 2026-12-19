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
 * Discovers both standard Android and Leanback launcher activities without
 * requesting QUERY_ALL_PACKAGES. A component exposed by both categories is
 * shown only once, preferring its Leanback identity.
 */
public final class AppScanner {

    private AppScanner() {
    }

    @NonNull
    public static List<AppInfo> scan(@NonNull Context context, boolean leanback) {
        PackageManager manager = context.getPackageManager();
        Map<String, AppInfo> unique = new LinkedHashMap<>();

        // TV vendors are inconsistent: some apps expose only LAUNCHER, while
        // others expose only LEANBACK_LAUNCHER. Query both on TV devices.
        addMatches(context, manager, unique, Intent.CATEGORY_LAUNCHER, false);
        if (leanback) {
            addMatches(context, manager, unique, Intent.CATEGORY_LEANBACK_LAUNCHER, true);
        }

        List<AppInfo> result = new ArrayList<>(unique.values());
        Collator collator = Collator.getInstance(Locale.getDefault());
        result.sort((left, right) -> collator.compare(left.getLabel(), right.getLabel()));
        return Collections.unmodifiableList(result);
    }

    private static void addMatches(@NonNull Context context, @NonNull PackageManager manager,
                                   @NonNull Map<String, AppInfo> unique,
                                   @NonNull String category, boolean isLeanback) {
        Intent query = new Intent(Intent.ACTION_MAIN);
        query.addCategory(category);

        List<ResolveInfo> matches;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            matches = manager.queryIntentActivities(
                    query, PackageManager.ResolveInfoFlags.of(0L));
        } else {
            matches = manager.queryIntentActivities(query, 0);
        }

        for (ResolveInfo match : matches) {
            if (match.activityInfo == null) continue;
            if (!match.activityInfo.enabled || !match.activityInfo.exported) continue;
            if (match.activityInfo.applicationInfo == null
                    || !match.activityInfo.applicationInfo.enabled) continue;

            String packageName = match.activityInfo.packageName;
            if (context.getPackageName().equals(packageName)) continue;
            String activityName = match.activityInfo.name;
            if (TextUtils.isEmpty(packageName) || TextUtils.isEmpty(activityName)) continue;

            CharSequence title = match.loadLabel(manager);
            if (TextUtils.isEmpty(title)) title = match.activityInfo.loadLabel(manager);
            String label = title == null ? packageName : title.toString().trim();
            if (label.isEmpty()) label = packageName;

            AppInfo app = new AppInfo(packageName, activityName, label, isLeanback);
            AppInfo existing = unique.get(app.getComponentKey());
            // Keep the TV-specific entry if the same activity advertises both categories.
            if (existing == null || (isLeanback && !existing.isLeanback())) {
                unique.put(app.getComponentKey(), app);
            }
        }
    }
}
