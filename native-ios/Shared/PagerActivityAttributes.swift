import ActivityKit
import Foundation

struct PagerActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var yesCount: Int
        var noCount: Int
        var pendingCount: Int
        var ownResponse: String?
        var isClosed: Bool
        var updatedAt: Date
    }

    var alarmID: UUID
    var title: String
    var message: String
    var priority: String
    var createdAt: Date
}
