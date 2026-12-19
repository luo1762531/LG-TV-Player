package com.fongmi.android.tv.appcenter;

import android.content.ComponentName;

import androidx.annotation.NonNull;

/**
 * Stable identity and display metadata for one launcher activity.
 */
public final class AppInfo {

    private final String packageName;
    private final String activityName;
    private final String label;
    private final boolean leanback;

    public AppInfo(@NonNull String packageName, @NonNull String activityName,
                   @NonNull String label, boolean leanback) {
        this.packageName = packageName;
        this.activityName = activityName;
        this.label = label;
        this.leanback = leanback;
    }

    @NonNull
    public String getPackageName() {
        return packageName;
    }

    @NonNull
    public String getActivityName() {
        return activityName;
    }

    @NonNull
    public String getLabel() {
        return label;
    }

    public boolean isLeanback() {
        return leanback;
    }

    @NonNull
    public ComponentName getComponentName() {
        return new ComponentName(packageName, activityName);
    }

    @NonNull
    public String getComponentKey() {
        return packageName + "/" + activityName;
    }
}
