import Foundation
import Security

enum JUVISPagerConfiguration {
    static let appGroup = "group.de.juvis.app"
    static let supabaseURL = URL(string: "https://qtoggqoxggzcxvkocoap.supabase.co")!
    static let supabasePublishableKey = "sb_publishable_fPiwo7_vH1pv1j6UJYuVdQ_Hqi-1IkG"

    // The value is expanded by Xcode to the signed App Group keychain access group.
    static var keychainAccessGroup: String {
        Bundle.main.object(forInfoDictionaryKey: "JUVIS_KEYCHAIN_GROUP") as? String
            ?? "$(AppIdentifierPrefix)group.de.juvis.app"
    }

    static var accessToken: String? {
        get { SharedKeychain.read(key: "supabase_access_token", accessGroup: keychainAccessGroup) }
        set {
            if let newValue, !newValue.isEmpty {
                SharedKeychain.save(newValue, key: "supabase_access_token", accessGroup: keychainAccessGroup)
            } else {
                SharedKeychain.delete(key: "supabase_access_token", accessGroup: keychainAccessGroup)
            }
        }
    }
}

private enum SharedKeychain {
    static func save(_ value: String, key: String, accessGroup: String) {
        let data = Data(value.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
            kSecAttrAccessGroup as String: accessGroup
        ]
        SecItemDelete(query as CFDictionary)
        var insert = query
        insert[kSecValueData as String] = data
        insert[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(insert as CFDictionary, nil)
    }

    static func read(key: String, accessGroup: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
            kSecAttrAccessGroup as String: accessGroup,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func delete(key: String, accessGroup: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: key,
            kSecAttrAccessGroup as String: accessGroup
        ]
        SecItemDelete(query as CFDictionary)
    }
}
