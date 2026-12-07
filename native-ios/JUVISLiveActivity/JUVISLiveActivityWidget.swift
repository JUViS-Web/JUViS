import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

struct JUVISLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: PagerActivityAttributes.self) { context in
            PagerLockScreenView(context: context)
                .activityBackgroundTint(Color.black)
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: "flame.fill").foregroundStyle(.red)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(context.state.isClosed ? "Beendet" : "AKTIV")
                        .font(.caption.bold())
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.attributes.title).font(.headline).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    responseButtons(alarmID: context.attributes.alarmID.uuidString, disabled: context.state.isClosed)
                }
            } compactLeading: {
                Image(systemName: "flame.fill").foregroundStyle(.red)
            } compactTrailing: {
                Text("\(context.state.pendingCount)")
            } minimal: {
                Image(systemName: "flame.fill").foregroundStyle(.red)
            }
        }
    }

    @ViewBuilder
    private func responseButtons(alarmID: String, disabled: Bool) -> some View {
        HStack(spacing: 10) {
            Button(intent: PagerResponseIntent(alarmID: alarmID, response: "yes")) {
                Label("JA · Dabei", systemImage: "checkmark")
                    .frame(maxWidth: .infinity)
            }
            .tint(.green)
            .disabled(disabled)

            Button(intent: PagerResponseIntent(alarmID: alarmID, response: "no")) {
                Label("NEIN", systemImage: "xmark")
                    .frame(maxWidth: .infinity)
            }
            .tint(.red)
            .disabled(disabled)
        }
        .buttonStyle(.borderedProminent)
    }
}

private struct PagerLockScreenView: View {
    let context: ActivityViewContext<PagerActivityAttributes>

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("JUVIS-PAGER", systemImage: "flame.fill")
                    .font(.caption.bold())
                    .foregroundStyle(.red)
                Spacer()
                Text(context.state.isClosed ? "ABGESCHLOSSEN" : "AKTIVER ALARM")
                    .font(.caption2.bold())
            }
            Text(context.attributes.title).font(.headline)
            Text(context.attributes.message).font(.subheadline).foregroundStyle(.secondary)
            HStack(spacing: 12) {
                count("Ja", context.state.yesCount, .green)
                count("Nein", context.state.noCount, .red)
                count("Offen", context.state.pendingCount, .secondary)
            }
            responseButtons(alarmID: context.attributes.alarmID.uuidString, disabled: context.state.isClosed)
        }
        .padding()
        .foregroundStyle(.white)
    }

    private func count(_ title: String, _ value: Int, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(value)").font(.title3.bold()).foregroundStyle(color)
            Text(title).font(.caption2).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func responseButtons(alarmID: String, disabled: Bool) -> some View {
        HStack(spacing: 10) {
            Button(intent: PagerResponseIntent(alarmID: alarmID, response: "yes")) {
                Text("JA · Dabei").frame(maxWidth: .infinity)
            }
            .tint(.green)
            .disabled(disabled)

            Button(intent: PagerResponseIntent(alarmID: alarmID, response: "no")) {
                Text("NEIN · Verhindert").frame(maxWidth: .infinity)
            }
            .tint(.red)
            .disabled(disabled)
        }
        .buttonStyle(.borderedProminent)
    }
}

@main
struct JUVISLiveActivityBundle: WidgetBundle {
    var body: some Widget {
        JUVISLiveActivityWidget()
    }
}
