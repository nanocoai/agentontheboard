import Foundation
import Security

/// Keeps the sign-in's refresh token in the macOS keychain: one item per office (account = the office's base URL),
/// under the companion's own service name, so it never shares or rotates the main app's sign-in. Tokens never go
/// into files, logs or settings.
public struct KeychainStore {
    public static let defaultService = "agent-office-companion"

    public let service: String
    /// A keychain file instead of the login keychain (the checks use one of their own).
    public let keychain: SecKeychain?

    public init(service: String = KeychainStore.defaultService, keychain: SecKeychain? = nil) {
        self.service = service
        self.keychain = keychain
    }

    private func query(_ account: String) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecAttrAccount as String: account]
        if let keychain { q[kSecMatchSearchList as String] = [keychain] }
        return q
    }

    /// Keeps `secret` for `account`, replacing what was there. False when it could not.
    @discardableResult
    public func save(account: String, secret: String) -> Bool {
        guard !account.isEmpty, !secret.isEmpty else { return false }
        let data = Data(secret.utf8)
        let status = SecItemUpdate(query(account) as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecSuccess { return true }
        guard status == errSecItemNotFound else { return false }
        var add: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                  kSecAttrAccount as String: account, kSecValueData as String: data,
                                  kSecAttrLabel as String: "Agent Office companion: \(account)"]
        if let keychain { add[kSecUseKeychain as String] = keychain }
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
    }

    /// The secret kept for `account`, or nil.
    public func load(account: String) -> String? {
        var q = query(account)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    public func erase(account: String) {
        SecItemDelete(query(account) as CFDictionary)
    }
}
