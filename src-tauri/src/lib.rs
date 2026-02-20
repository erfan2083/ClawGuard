mod ssh;
mod policy;
mod checks;
mod commands;
mod activity_log;
mod tunnel;
mod profile;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_handle = app.handle().clone();
            // Initialize activity log
            activity_log::init_log(&app_handle);
            Ok(())
        })
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                // Clean up the SSH tunnel on window close
                let _ = tunnel::stop_tunnel();
            }
        })
        .invoke_handler(tauri::generate_handler![
            // Connection
            commands::test_connection,
            commands::save_profile,
            commands::load_profiles,
            commands::delete_profile,
            // Preflight Audit
            commands::run_preflight_audit,
            // Tailscale
            commands::check_tailscale,
            commands::get_tailscale_install_commands,
            // SSH Hardening
            commands::get_ssh_config,
            commands::preview_ssh_hardening,
            commands::apply_ssh_hardening,
            commands::rollback_ssh_hardening,
            // Firewall
            commands::check_firewall,
            // OpenClaw
            commands::check_openclaw,
            commands::get_openclaw_install_commands,
            // Dashboard / Tunnel
            commands::start_ssh_tunnel,
            commands::stop_ssh_tunnel,
            commands::get_tunnel_status,
            // Security Report
            commands::generate_security_report,
            commands::export_report,
            // Activity Log
            commands::get_activity_log,
            // Dry run mode
            commands::set_dry_run,
            commands::get_dry_run,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ClawGuard");
}
