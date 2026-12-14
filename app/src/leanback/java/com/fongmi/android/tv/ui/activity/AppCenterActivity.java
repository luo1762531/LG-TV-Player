package com.fongmi.android.tv.ui.activity;

import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;
import androidx.recyclerview.widget.GridLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewbinding.ViewBinding;
import com.fongmi.android.tv.R;
import com.fongmi.android.tv.appcenter.AppCenterPreferences;
import com.fongmi.android.tv.appcenter.AppInfo;
import com.fongmi.android.tv.appcenter.AppScanner;
import com.fongmi.android.tv.databinding.ActivityAppCenterBinding;
import com.fongmi.android.tv.ui.adapter.AppCenterAdapter;
import com.fongmi.android.tv.ui.base.BaseActivity;
import java.util.ArrayList;
import java.util.List;
import java.util.Comparator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class AppCenterActivity extends BaseActivity implements AppCenterAdapter.Listener {
    private ActivityAppCenterBinding binding;
    private AppCenterAdapter adapter;
    private AppCenterPreferences preferences;
    private int pendingFocusPosition = RecyclerView.NO_POSITION;
    private final ExecutorService scanExecutor = Executors.newSingleThreadExecutor();
    private Future<?> scanTask;
    private int scanGeneration;

    @Override protected ViewBinding getBinding() {
        binding = ActivityAppCenterBinding.inflate(getLayoutInflater());
        return binding;
    }

    @Override protected void initView(Bundle state) {
        preferences = new AppCenterPreferences(this);
        binding.recycler.setHasFixedSize(true);
        binding.recycler.setItemAnimator(null);
        binding.recycler.setLayoutManager(new GridLayoutManager(this, 5));
        adapter = new AppCenterAdapter(this, this);
        binding.recycler.setAdapter(adapter);
        binding.recycler.addOnChildAttachStateChangeListener(new RecyclerView.OnChildAttachStateChangeListener() {
            @Override public void onChildViewAttachedToWindow(android.view.View view) {
                int position = binding.recycler.getChildAdapterPosition(view);
                if (position == pendingFocusPosition) {
                    view.requestFocus();
                    pendingFocusPosition = RecyclerView.NO_POSITION;
                }
            }
            @Override public void onChildViewDetachedFromWindow(android.view.View view) { }
        });
    }

    @Override protected void onResume() {
        super.onResume();
        refreshApps();
    }

    private void refreshApps() {
        final int generation = ++scanGeneration;
        if (scanTask != null) scanTask.cancel(true);
        scanTask = scanExecutor.submit(() -> {
            List<AppInfo> scanned = AppScanner.scan(getApplicationContext(), true);
            runOnUiThread(() -> {
                if (generation != scanGeneration || isFinishing() || isDestroyed()) return;
                List<AppInfo> visible = new ArrayList<>();
                for (AppInfo app : scanned) {
                    if (!preferences.isHidden(app.getComponentKey())) visible.add(app);
                }
                visible.sort(Comparator.comparing((AppInfo app) -> !preferences.isFavorite(app.getComponentKey()))
                        .thenComparing(AppInfo::getLabel, String.CASE_INSENSITIVE_ORDER));
                adapter.setItems(visible);
                restoreFocus();
            });
        });
    }

    @Override protected void onDestroy() {
        scanGeneration++;
        if (scanTask != null) scanTask.cancel(true);
        scanExecutor.shutdownNow();
        super.onDestroy();
    }

    private void restoreFocus() {
        if (adapter.getItemCount() == 0) return;
        int position = adapter.indexOf(preferences.getLastFocusedComponent());
        if (position < 0) position = 0;
        final int target = position;
        pendingFocusPosition = target;
        binding.recycler.scrollToPosition(target);
        binding.recycler.post(() -> {
            RecyclerView.ViewHolder holder = binding.recycler.findViewHolderForAdapterPosition(target);
            if (holder != null && pendingFocusPosition == target) {
                holder.itemView.requestFocus();
                pendingFocusPosition = RecyclerView.NO_POSITION;
            }
        });
    }

    @Override public void onAppFocused(AppInfo app) {
        preferences.setLastFocusedComponent(app.getComponentKey());
    }

    @Override public void onAppLongClicked(AppInfo app) {
        boolean favorite = !preferences.isFavorite(app.getComponentKey());
        preferences.setFavorite(app.getComponentKey(), favorite);
        Toast.makeText(this, favorite ? R.string.app_favorite_added : R.string.app_favorite_removed, Toast.LENGTH_SHORT).show();
        refreshApps();
    }

    @Override public void onAppClicked(AppInfo app) {
        preferences.setLastFocusedComponent(app.getComponentKey());
        Intent launch = new Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
                .setComponent(app.getComponentName());
        try {
            startActivity(launch);
        } catch (Exception ignored) {
            // Some vendor launchers omit the category on their exported activity.
            try { startActivity(new Intent().setComponent(app.getComponentName())); }
            catch (Exception ignoredAgain) { }
        }
    }
}
