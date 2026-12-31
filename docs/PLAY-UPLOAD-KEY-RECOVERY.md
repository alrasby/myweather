# MyWeather Play upload key recovery

The encrypted backup of the existing Play upload key for
`net.nabdhserv.myweather` is stored in the access-restricted
[MyWeather Drive folder](https://drive.google.com/drive/folders/1l8P6dGd_JLq_uNImfDDxwqVcwSTZri7K).
Look for `MyWeather-Play-upload-key-build163.tar.gpg` and the
[verified Arabic recovery guide](https://drive.google.com/file/d/1mpGqvIFwVCeXQkYHIBvBogh9tJ10-kQ2/view).

[GitHub Actions run 53023255245](https://github.com/alrasby/myweather/actions/runs/53023255245)
decrypted the archive and verified that the restored private key could
be opened. The restored upload certificate matched build 163. The
application was not rebuilt and the signing key was not changed.

| Verification | SHA-256 |
| --- | --- |
| Build 163 Play upload certificate | `3beb5ef19402c3411be1ad094a9f51fea80d3a35e5b92971b47f5f84169a0e91` |
| Encrypted backup archive | `2143eaa49878d4a92017f09fb4c7413dc5bff6714a921531983002e9a06bd5bf` |

For recovery in a future session, use the Drive guide and a trusted
device with access to the archive. Enter the recovery password locally
from the password manager. The recovery password is stored separately
from the archive and is not committed to Git.
