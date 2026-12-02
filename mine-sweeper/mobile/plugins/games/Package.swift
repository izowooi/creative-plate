// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "KmineGames",
    platforms: [.iOS(.v16)],
    products: [
        .library(name: "KmineGames", targets: ["GamesPlugin"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "../../node_modules/@capacitor/ios")
    ],
    targets: [
        .target(
            name: "GamesPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ],
            path: "ios/Sources/GamesPlugin")
    ]
)
