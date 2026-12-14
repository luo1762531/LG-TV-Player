package com.fongmi.android.tv.appcenter;

import android.content.Context;
import android.content.SharedPreferences;
import android.text.TextUtils;

import androidx.annotation.NonNull;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * Private, app-center-only preferences. These values are deliberately kept
 * outside the player's Room database and default preference namespace.
 */
public final class AppCenterPreferences {

    private static final String FILE_NAME = "lg_app_center";
    private static final String FAVORITES = "favorites";
    private static final String HIDDEN = "hidden";
    private static final String LAST_FOCUSED = "last_focused_component";

    private final SharedPreferences preferences;

    public AppCenterPreferences(@NonNull Context context) {
        preferences = context.getApplicationContext()
                .getSharedPreferences(FILE_NAME, Context.MODE_PRIVATE);
    }

    public boolean isFavorite(@NonNull String componentKey) {
        return getSet(FAVORITES).contains(componentKey);
    }

    public void setFavorite(@NonNull String componentKey, boolean favorite) {
        updateSet(FAVORITES, componentKey, favorite);
    }

    @NonNull
    public Set<String> getFavorites() {
        return getSet(FAVORITES);
    }

    public boolean isHidden(@NonNull String componentKey) {
        return getSet(HIDDEN).contains(componentKey);
    }

    public void setHidden(@NonNull String componentKey, boolean hidden) {
        updateSet(HIDDEN, componentKey, hidden);
    }

    @NonNull
    public Set<String> getHidden() {
        return getSet(HIDDEN);
    }

    public void setLastFocusedComponent(String componentKey) {
        preferences.edit().putString(LAST_FOCUSED,
                TextUtils.isEmpty(componentKey) ? null : componentKey).apply();
    }

    @NonNull
    public String getLastFocusedComponent() {
        return preferences.getString(LAST_FOCUSED, "");
    }

    /**
     * Removes every saved component belonging to a package that was uninstalled.
     * Package updates must not call this method.
     */
    public void removePackage(@NonNull String packageName) {
        String prefix = packageName + "/";
        removePackageFromSet(FAVORITES, prefix);
        removePackageFromSet(HIDDEN, prefix);
        String focused = getLastFocusedComponent();
        if (focused.startsWith(prefix)) setLastFocusedComponent(null);
    }

    @NonNull
    private Set<String> getSet(String key) {
        Set<String> values = preferences.getStringSet(key, Collections.emptySet());
        return Collections.unmodifiableSet(new HashSet<>(values));
    }

    private void updateSet(String key, String componentKey, boolean included) {
        if (TextUtils.isEmpty(componentKey)) return;
        Set<String> values = new HashSet<>(preferences.getStringSet(key, Collections.emptySet()));
        if (included) values.add(componentKey);
        else values.remove(componentKey);
        preferences.edit().putStringSet(key, values).apply();
    }

    private void removePackageFromSet(String key, String prefix) {
        Set<String> values = new HashSet<>(preferences.getStringSet(key, Collections.emptySet()));
        values.removeIf(value -> value.startsWith(prefix));
        preferences.edit().putStringSet(key, values).apply();
    }
}
