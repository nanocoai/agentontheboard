// swift-tools-version: 5.10
// Agent Office's menu bar companion for the Mac: what waits on you, your coins and level, who is in, and a
// notification when someone starts waiting on you. Build the app with scripts/build-app.sh; run the checks with
// `swift run CompanionTests` (no Xcode needed).
import PackageDescription

let package = Package(
    name: "AgentOfficeCompanion",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "AgentOfficeCompanion", targets: ["AgentOfficeCompanion"]),
    ],
    targets: [
        // Everything that is not the menu: addresses, sign-in, the feed, the summary, the keychain. Foundation only.
        .target(name: "CompanionCore"),
        .executableTarget(name: "AgentOfficeCompanion", dependencies: ["CompanionCore"]),
        // A plain program that checks CompanionCore (swift test needs Xcode for its test libraries).
        .executableTarget(name: "CompanionTests", dependencies: ["CompanionCore"], path: "Tests/CompanionTests"),
    ]
)
