/** Jest stand-in for lucide-react-native: every icon renders nothing. */
const Icon = () => null;
module.exports = new Proxy({ __esModule: true }, { get: (target, key) => (key in target ? target[key] : Icon) });
