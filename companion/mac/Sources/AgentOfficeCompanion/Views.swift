import CompanionCore
import SwiftUI

/// The menu bar's icon: the office, with the number of asks waiting on the person when there are any.
struct MenuLabel: View {
    @ObservedObject var model: CompanionModel

    var body: some View {
        let n = model.summary.waitsOnMe.count
        if n > 0 {
            Text("\(Image(systemName: "building.2.fill")) \(n)")
        } else {
            Image(systemName: model.phase == .offline ? "building.2.crop.circle" : "building.2")
        }
    }
}

/// The menu: connect to an office, or what waits on you, your coins and level and who is in.
struct MenuView: View {
    @ObservedObject var model: CompanionModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            switch model.phase {
            case .needsOffice, .connecting, .signingIn:
                ConnectView(model: model)
            case .connected, .offline:
                OfficeView(model: model)
            }
            Divider()
            HStack {
                Button("Open Agent Office") { model.openApp() }
                    .disabled(!model.appInstalled)
                    .help(model.appInstalled ? "Opens the office app" : "Agent Office is not installed on this Mac")
                Spacer()
                if model.office != nil {
                    Button("Sign out") { model.signOut() }
                }
                Button("Quit") { NSApplication.shared.terminate(nil) }
            }
            .buttonStyle(.borderless)
        }
        .padding(14)
        .frame(width: 340)
    }
}

struct ConnectView: View {
    @ObservedObject var model: CompanionModel

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Connect to your office").font(.headline)
            Text("Type the address your team uses for Agent Office.")
                .font(.callout).foregroundStyle(.secondary)
            TextField("office.example.com", text: $model.address)
                .textFieldStyle(.roundedBorder)
                .onSubmit { model.connect() }
                .disabled(model.phase != .needsOffice)
            HStack {
                switch model.phase {
                case .connecting:
                    ProgressView().controlSize(.small)
                    Text("Connecting…").foregroundStyle(.secondary)
                case .signingIn:
                    ProgressView().controlSize(.small)
                    Text("Finish signing in in your browser.").foregroundStyle(.secondary)
                    Spacer()
                    Button("Cancel") { model.cancel() }
                default:
                    Spacer()
                    Button("Sign in") { model.connect() }
                        .keyboardShortcut(.defaultAction)
                }
            }
            if let m = model.message {
                Text(m).font(.callout).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct OfficeView: View {
    @ObservedObject var model: CompanionModel

    var body: some View {
        let s = model.summary
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text(s.office.isEmpty ? "Your office" : s.office).font(.headline)
                Spacer()
                if model.phase == .offline {
                    Label("Offline", systemImage: "wifi.exclamationmark").font(.caption).foregroundStyle(.orange)
                } else if let at = model.updatedAt {
                    Text(at, style: .time).font(.caption).foregroundStyle(.secondary)
                }
                Button { model.refreshNow() } label: { Image(systemName: "arrow.clockwise") }
                    .buttonStyle(.borderless).help("Check now")
            }
            if model.phase == .offline, let m = model.message {
                Text(m).font(.caption).foregroundStyle(.orange).fixedSize(horizontal: false, vertical: true)
            }
            waits(s)
            score(s)
            here(s)
        }
    }

    @ViewBuilder private func waits(_ s: Summary) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(s.waitsOnMe.isEmpty ? "Nothing waits on you" : "Waiting on you · \(s.waitsOnMe.count)")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(s.waitsOnMe.isEmpty ? Color.secondary : Color.pink)
            ForEach(s.waitsOnMe.prefix(6)) { w in
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("⏳")
                    VStack(alignment: .leading, spacing: 1) {
                        Text(w.from).font(.callout.weight(.medium))
                        Text(w.text).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                    }
                    Spacer()
                    if let since = w.since {
                        Text(Summary.ago(Date().timeIntervalSince(since))).font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            if s.waitsOnMe.count > 6 {
                Text("and \(s.waitsOnMe.count - 6) more in the office").font(.caption).foregroundStyle(.secondary)
            }
            if s.myAsks > 0 {
                Text("You wait on others: \(s.myAsks)").font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder private func score(_ s: Summary) -> some View {
        if s.coins != nil || s.level != nil {
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    if let c = s.coins { Text("🪙 \(c)").font(.callout.weight(.semibold)) }
                    Spacer()
                    if let l = s.level {
                        Text("Level \(l.n ?? 1)" + ((l.name ?? "").isEmpty ? "" : " · \(l.name!)")).font(.callout)
                    }
                }
                if let p = s.level?.progress { ProgressView(value: min(max(p, 0), 1)).tint(.mint) }
            }
        }
    }

    @ViewBuilder private func here(_ s: Summary) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(s.here.isEmpty ? "Nobody else is in right now" : "In the office now · \(s.here.count)")
                .font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
            ForEach(s.here.prefix(8)) { h in
                HStack(spacing: 6) {
                    Circle().fill(h.working ? Color.green : Color.yellow).frame(width: 7, height: 7)
                    Image(systemName: h.agent ? "cpu" : "person.fill").font(.caption).foregroundStyle(.secondary)
                    Text(h.name).font(.callout)
                    if let a = h.activity {
                        Text(a).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
            }
            if s.here.count > 8 {
                Text("and \(s.here.count - 8) more").font(.caption).foregroundStyle(.secondary)
            }
        }
    }
}
