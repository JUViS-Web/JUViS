import AppIntents
import Foundation

struct PagerResponseIntent: AppIntent {
    static var title: LocalizedStringResource = "Pager-Rückmeldung"
    static var description = IntentDescription("Speichert die persönliche JUVIS-Pager-Rückmeldung.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Alarm-ID")
    var alarmID: String

    @Parameter(title: "Antwort")
    var response: String

    init() {}

    init(alarmID: String, response: String) {
        self.alarmID = alarmID
        self.response = response
    }

    func perform() async throws -> some IntentResult {
        guard response == "yes" || response == "no" else {
            throw PagerIntentError.invalidResponse
        }
        guard let token = JUVISPagerConfiguration.accessToken, !token.isEmpty else {
            throw PagerIntentError.notSignedIn
        }

        let endpoint = JUVISPagerConfiguration.supabaseURL
            .appendingPathComponent("rest")
            .appendingPathComponent("v1")
            .appendingPathComponent("rpc")
            .appendingPathComponent("juvis_respond_pager_alarm")

        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(JUVISPagerConfiguration.supabasePublishableKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "p_alarm_id": alarmID,
            "p_response": response
        ])

        let (_, responseValue) = try await URLSession.shared.data(for: request)
        guard let http = responseValue as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            throw PagerIntentError.serverRejected
        }
        return .result()
    }
}

enum PagerIntentError: Error, LocalizedError {
    case invalidResponse
    case notSignedIn
    case serverRejected

    var errorDescription: String? {
        switch self {
        case .invalidResponse: return "Ungültige Pager-Antwort."
        case .notSignedIn: return "Bitte JUVIS öffnen und erneut anmelden."
        case .serverRejected: return "Die Rückmeldung konnte nicht gespeichert werden."
        }
    }
}
