package com.fongmi.android.tv.ui.adapter;

import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.drawable.Drawable;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;
import com.fongmi.android.tv.R;
import com.fongmi.android.tv.appcenter.AppInfo;
import java.util.ArrayList;
import java.util.List;

public final class AppCenterAdapter extends RecyclerView.Adapter<AppCenterAdapter.Holder> {
    public interface Listener {
        void onAppFocused(AppInfo app);
        void onAppClicked(AppInfo app);
        void onAppLongClicked(AppInfo app);
    }
    private final Context context;
    private final Listener listener;
    private final List<AppInfo> items = new ArrayList<>();

    public AppCenterAdapter(Context context, Listener listener) {
        this.context = context;
        this.listener = listener;
        setHasStableIds(true);
    }
    public void setItems(List<AppInfo> apps) {
        items.clear();
        items.addAll(apps);
        notifyDataSetChanged();
    }
    public int indexOf(String key) {
        if (key == null) return -1;
        for (int i = 0; i < items.size(); i++)
            if (key.equals(items.get(i).getComponentKey())) return i;
        return -1;
    }
    @Override public long getItemId(int position) {
        String key = items.get(position).getComponentKey();
        long hash = 0xcbf29ce484222325L;
        for (int i = 0; i < key.length(); i++) { hash ^= key.charAt(i); hash *= 0x100000001b3L; }
        return hash;
    }
    @NonNull @Override public Holder onCreateViewHolder(@NonNull ViewGroup parent, int type) {
        return new Holder(LayoutInflater.from(parent.getContext()).inflate(R.layout.item_app_center, parent, false));
    }
    @Override public void onBindViewHolder(@NonNull Holder holder, int position) {
        AppInfo app = items.get(position);
        holder.title.setText(app.getLabel());
        try {
            Drawable icon = context.getPackageManager().getActivityIcon(app.getComponentName());
            holder.icon.setImageDrawable(icon);
        } catch (PackageManager.NameNotFoundException exception) {
            try { holder.icon.setImageDrawable(context.getPackageManager().getApplicationIcon(app.getPackageName())); }
            catch (PackageManager.NameNotFoundException ignored) { holder.icon.setImageResource(android.R.drawable.sym_def_app_icon); }
        }
        holder.itemView.setOnFocusChangeListener((view, focused) -> {
            view.animate().scaleX(focused ? 1.06f : 1f).scaleY(focused ? 1.06f : 1f).setDuration(120).start();
            if (focused) listener.onAppFocused(app);
        });
        holder.itemView.setOnClickListener(view -> listener.onAppClicked(app));
        holder.itemView.setOnLongClickListener(view -> {
            listener.onAppLongClicked(app);
            return true;
        });
    }
    @Override public int getItemCount() { return items.size(); }
    static final class Holder extends RecyclerView.ViewHolder {
        final ImageView icon;
        final TextView title;
        Holder(View view) {
            super(view);
            icon = view.findViewById(R.id.icon);
            title = view.findViewById(R.id.title);
        }
    }
}
