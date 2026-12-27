import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        PantallaPrincipal()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// La página de la app, con lo que esta app agrega a Capacitor.
final class PantallaPrincipal: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DescargasPlugin())
    }
}
