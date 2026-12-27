import SwiftUI

struct ContentView: View {
    var body: some View {
        ZStack {
            Color("LaunchBackground").ignoresSafeArea()
            LiberWebView()
        }
        .preferredColorScheme(.dark)
    }
}

#Preview {
    ContentView()
}
