import http.client,socket,threading,time,unittest
from unittest.mock import patch
import server

class ExhaustionTests(unittest.TestCase):
    def setUp(self):
        server.CALLS.clear();server.TOTAL.clear()
    def test_denied_new_clients_cannot_grow_ip_table(self):
        for i in range(480):self.assertTrue(server.allow(str(i)))
        size=len(server.CALLS)
        for i in range(5000):self.assertFalse(server.allow('denied-'+str(i)))
        self.assertEqual(len(server.CALLS),size)
    def test_rate_window_expires_without_blocking_recovery(self):
        with patch.object(server.time,'monotonic',return_value=100):
            for _ in range(45):self.assertTrue(server.allow('client'))
            self.assertFalse(server.allow('client'))
        with patch.object(server.time,'monotonic',return_value=161):
            self.assertTrue(server.allow('client'))
    def test_slow_socket_cap_and_timeout_release_capacity(self):
        srv=server.BoundedHTTPServer(('127.0.0.1',0),server.Handler,max_connections=1,connection_timeout=.2)
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        self.addCleanup(srv.server_close);self.addCleanup(srv.shutdown)
        host,port=srv.server_address
        slow=socket.create_connection((host,port));self.addCleanup(slow.close)
        slow.settimeout(2);slow.sendall(b'GET /health HTTP/1.0\r\n')
        deadline=time.monotonic()+2
        while srv.connections.acquire(blocking=False):
            srv.connections.release()
            if time.monotonic()>deadline:self.fail('socket was not admitted')
            time.sleep(.005)
        rejected=socket.create_connection((host,port));self.addCleanup(rejected.close)
        rejected.settimeout(1);self.assertEqual(rejected.recv(1),b'')
        self.assertEqual(slow.recv(1),b'')
        deadline=time.monotonic()+2
        while not srv.connections.acquire(blocking=False):
            if time.monotonic()>deadline:self.fail('permit leaked')
            time.sleep(.005)
        srv.connections.release()
        connection=http.client.HTTPConnection(host,port,timeout=2);self.addCleanup(connection.close)
        connection.request('GET','/health');self.assertIn(connection.getresponse().status,(200,503))
    def test_oversized_target_is_rejected_before_parsing(self):
        srv=server.BoundedHTTPServer(('127.0.0.1',0),server.Handler)
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        self.addCleanup(srv.server_close);self.addCleanup(srv.shutdown)
        connection=http.client.HTTPConnection(*srv.server_address,timeout=2);self.addCleanup(connection.close)
        connection.request('GET','/api?q='+'a'*2050)
        self.assertEqual(connection.getresponse().status,414)
