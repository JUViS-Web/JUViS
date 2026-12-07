import ActivityKit
import Foundation

@MainActor
final class PagerLiveActivityManager {
    static let shared = PagerLiveActivityManager()
    private init() {}

    @discardableResult
    func start(
        alarmID: UUID,
        title: String,
        message: String,
        priority: String,
        yesCount: Int = 0,
        noCount: Int = 0,
        pendingCount: Int = 0
    ) throws -> String {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            throw PagerLiveActivityError.activitiesDisabled
        }

        let attributes = PagerActivityAttributes(
            alarmID: alarmID,
            title: title,
            message: message,
            priority: priority,
            createdAt: Date()
        )
        let state = PagerActivityAttributes.ContentState(
            yesCount: yesCount,
            noCount: noCount,
            pendingCount: pendingCount,
            ownResponse: nil,
            isClosed: false,
            updatedAt: Date()
        )
        let activity = try Activity.request(
            attributes: attributes,
            content: ActivityContent(state: state, staleDate: nil),
            pushType: .token
        )
        return activity.id
    }

    func update(
        alarmID: UUID,
        yesCount: Int,
        noCount: Int,
        pendingCount: Int,
        ownResponse: String?,
        isClosed: Bool
    ) async {
        let state = PagerActivityAttributes.ContentState(
            yesCount: yesCount,
            noCount: noCount,
            pendingCount: pendingCount,
            ownResponse: ownResponse,
            isClosed: isClosed,
            updatedAt: Date()
        )
        for activity in Activity<PagerActivityAttributes>.activities
        where activity.attributes.alarmID == alarmID {
            await activity.update(ActivityContent(state: state, staleDate: nil))
            if isClosed {
                await activity.end(nil, dismissalPolicy: .after(Date().addingTimeInterval(30)))
            }
        }
    }

    func endAll() async {
        for activity in Activity<PagerActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }
}

enum PagerLiveActivityError: Error {
    case activitiesDisabled
}
