import SwiftUI

@main
struct JUVISNativeApp: App {
    var body: some Scene {
        WindowGroup {
            NativePagerHomeView()
        }
    }
}

struct NativePagerHomeView: View {
    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                Image(systemName: "flame.fill")
                    .font(.system(size: 42))
                    .foregroundStyle(.red)
                Text("JUVIS")
                    .font(.largeTitle.bold())
                Text("Native Pager")
                    .font(.title3.weight(.semibold))
                Text("Die native Pager-Oberfläche wird mit dem bestehenden JUVIS-Konto verbunden. Live-Aktivitäten erscheinen, sobald die Anmeldung und der Alarm-Sync eingerichtet sind.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                Label("Live-Aktivitäten werden unterstützt", systemImage: "livephoto")
                    .font(.footnote)
                    .padding(.top, 8)
            }
            .padding(24)
            .navigationTitle("Pager")
        }
    }
}
