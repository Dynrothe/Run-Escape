package io.jere.run_escape;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public final class RelayPolicyTest {
    private static final String COLLECTOR = "https://collector.example/v1/runs";

    // The no-remote-addresses baseline every other assertion below is built from, kept as one
    // constant rather than repeated per test: these tests check that a given relay/collector/
    // cloud-save URL shows up where it should (and nowhere else), not the fixed text of the
    // directives that never change (default-src, img-src, and so on - that whole shape is
    // checked once, in soloNeedsNoRemoteOrigin).
    private static final String SOLO = "default-src 'self' blob: data;connect-src 'self' blob:;"
            + "img-src 'self' blob: data: https:;font-src 'self' data:;"
            + "media-src 'self' blob: data:;worker-src 'self' blob:;"
            + "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval';style-src 'self' blob:;"
            + "frame-src 'self';object-src 'none';base-uri 'self';"
            + "form-action 'none';frame-ancestors 'none'";

    // The connect-src directive alone, for the tests about which remote addresses are allowed.
    private static String connectSrc(RelayPolicy policy) {
        for (String directive : policy.contentSecurityPolicy().split(";")) {
            if (directive.startsWith("connect-src")) return directive;
        }
        throw new AssertionError("no connect-src directive");
    }

    @Test
    public void inlineScriptsNeedTheirOwnNonce() {
        RelayPolicy policy = new RelayPolicy("");
        String csp = policy.contentSecurityPolicy("abc123==");
        assertTrue(csp, csp.contains("script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' 'nonce-abc123==';"));
        assertFalse(csp, csp.contains("unsafe-inline"));
        assertTrue(policy.contentSecurityPolicy().contains("script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval';"));
    }

    @Test
    public void soloNeedsNoRemoteOrigin() {
        RelayPolicy policy = new RelayPolicy("");
        assertEquals(SOLO, policy.contentSecurityPolicy());
        assertFalse(policy.allowsNetworkRequest("GET", "https://relay.example/coop"));
    }

    @Test
    public void allowsTheRelaysHttpsAvailabilityAndRoomEndpoints() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop");
        assertTrue(policy.allowsNetworkRequest("GET", "https://relay.example/coop"));
        assertTrue(policy.allowsNetworkRequest("GET", "https://relay.example/coop/room/ABC?player=1"));
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example", connectSrc(policy));
    }

    @Test
    public void onlyGetsFromTheRelay() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop");
        assertFalse(policy.allowsNetworkRequest("POST", "https://relay.example/coop"));
        assertFalse(policy.allowsNetworkRequest("OPTIONS", "https://relay.example/coop"));
    }

    @Test
    public void normalizesDefaultPortsAndHostCase() {
        RelayPolicy policy = new RelayPolicy("wss://Relay.Example:443/coop");
        assertTrue(policy.allowsNetworkRequest("GET", "https://relay.example/coop"));
        assertTrue(policy.allowsNetworkRequest("GET", "https://RELAY.EXAMPLE:443/coop"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://relay.example:444/coop"));
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example", connectSrc(policy));
    }

    @Test
    public void keepsAnExplicitRelayPort() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example:8443/coop");
        assertTrue(policy.allowsNetworkRequest("GET", "https://relay.example:8443/coop"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://relay.example/coop"));
        assertEquals("connect-src 'self' blob: https://relay.example:8443 wss://relay.example:8443", connectSrc(policy));
    }

    @Test
    public void rejectsOtherHostsCredentialsAndInsecureSchemes() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop");
        for (String url : new String[]{
                "https://relay.example.evil.test/coop", "https://evil.test/coop",
                "https://relay.example@evil.test/coop", "https://name@relay.example/coop",
                "http://relay.example/coop", "wss://relay.example/coop",
                "file:///coop", "javascript:alert(1)", "https://relay.example:0/coop",
                "https://relay.example:65536/coop", "https://relay.example/coop#fragment",
                "not a URL", "", null
        }) assertFalse(url, policy.allowsNetworkRequest("GET", url));
    }

    @Test
    public void invalidConfigurationFailsClosed() {
        for (String url : new String[]{
                "ws://relay.example/coop", "https://relay.example/coop", "wss:///coop",
                "wss://name@relay.example/coop", "wss://relay.example/coop?key=1",
                "wss://relay.example/coop#fragment", "wss://relay.example:0/coop",
                "wss://relay.example:65536/coop", "garbage", null
        }) {
            RelayPolicy policy = new RelayPolicy(url);
            assertEquals(SOLO, policy.contentSecurityPolicy());
            assertFalse(policy.allowsNetworkRequest("GET", "https://relay.example/coop"));
        }
    }

    @Test
    public void supportsIpv6RelayOrigins() {
        RelayPolicy policy = new RelayPolicy("wss://[::1]:8443/coop");
        assertTrue(policy.allowsNetworkRequest("GET", "https://[::1]:8443/coop"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://[::1]:443/coop"));
        assertEquals("connect-src 'self' blob: https://[::1]:8443 wss://[::1]:8443", connectSrc(policy));
    }

    @Test
    public void postsRunsOnlyToTheCollectorsOneUrl() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop", COLLECTOR);
        assertTrue(policy.allowsNetworkRequest("POST", COLLECTOR));
        assertTrue(policy.allowsNetworkRequest("OPTIONS", COLLECTOR));
        assertTrue(policy.allowsNetworkRequest("POST", "https://Collector.Example:443/v1/runs"));
        for (String url : new String[]{
                "https://collector.example/v1/runs/", "https://collector.example/v1/other",
                "https://collector.example/v1/runs?x=1", "https://collector.example:444/v1/runs",
                "http://collector.example/v1/runs", "https://relay.example/v1/runs",
                "https://name@collector.example/v1/runs"
        }) assertFalse(url, policy.allowsNetworkRequest("POST", url));
        assertFalse(policy.allowsNetworkRequest("GET", COLLECTOR));
        assertFalse(policy.allowsNetworkRequest("PUT", COLLECTOR));
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example " + COLLECTOR,
                connectSrc(policy));
    }

    @Test
    public void anInvalidCollectorIsLeftOut() {
        for (String url : new String[]{
                "http://collector.example/v1/runs", "https://collector.example/runs",
                "https://collector.example/v1/runs?key=1", "https://name@collector.example/v1/runs",
                "garbage", "", null
        }) {
            RelayPolicy policy = new RelayPolicy("", url);
            assertEquals(SOLO, policy.contentSecurityPolicy());
            assertFalse(url, policy.allowsNetworkRequest("POST", "https://collector.example/v1/runs"));
        }
    }
    @Test
    public void letsTheGameReachTheCloudSaveWorkersV1Alone() {
        RelayPolicy policy = new RelayPolicy("wss://relay.example/coop", COLLECTOR, "https://Saves.Example");
        for (String method : new String[]{"GET", "PUT", "POST", "DELETE", "OPTIONS"}) {
            assertTrue(method, policy.allowsNetworkRequest(method, "https://saves.example/v1/save"));
        }
        assertFalse(policy.allowsNetworkRequest("PATCH", "https://saves.example/v1/save"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://saves.example/"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://saves.example/v1/save?x=1"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://saves.example:8443/v1/save"));
        assertFalse(policy.allowsNetworkRequest("GET", "https://saves.example.evil.test/v1/save"));
        assertFalse(policy.allowsNetworkRequest("GET", "http://saves.example/v1/save"));
        assertFalse(policy.allowsNetworkRequest("PUT", "https://relay.example/v1/save"));
        assertEquals("connect-src 'self' blob: https://relay.example wss://relay.example " + COLLECTOR
                + " https://saves.example/v1/", connectSrc(policy));
    }

    @Test
    public void ignoresACloudSaveUrlThatIsntAnHttpsOrigin() {
        for (String url : new String[]{"http://saves.example", "https://saves.example/v1/save",
                "https://name@saves.example", "https://saves.example?x=1", "not a URL", "", null}) {
            RelayPolicy policy = new RelayPolicy("", "", url);
            assertEquals(String.valueOf(url), SOLO, policy.contentSecurityPolicy());
            assertFalse(policy.allowsNetworkRequest("GET", "https://saves.example/v1/save"));
        }
    }
}
