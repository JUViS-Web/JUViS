import Foundation

enum JUVISPagerConfiguration {
    // Must match the App Group enabled for BOTH Xcode targets.
    static let appGroup = "group.de.juvis.app"

    // Public Supabase project URL and publishable key. Never place service_role here.
    static let supabaseURL = URL(string: "https://qtoggqoxggzcxvkocoap.supabase.co")!
    static let supabasePublishableKey = "sb_publishable_fPiwo7_vH1pv1j6UJYuVdQ_Hqi-1IkG"

    static var sharedDefaults: UserDefaults? {
        UserDefaults(suiteName: appGroup)
    }

    static var accessToken: String? {
        sharedDefaults?.string(forKey: "supabase_access_token")
    }
}
