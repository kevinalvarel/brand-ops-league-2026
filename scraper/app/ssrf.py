import ipaddress
import socket
from urllib.parse import ParseResult, urlparse

CGNAT_NETWORK = ipaddress.ip_network("100.64.0.0/10")


class SSRFError(ValueError):
    """Raised when a URL fails anti-SSRF validation."""


class UrlSecurityValidator:
    """Validates external URLs against SSRF vectors (private/loopback/metadata IPs)."""

    FORBIDDEN_HOST_SUFFIXES = (".local", ".internal")

    @staticmethod
    def is_forbidden_ip(raw_ip: str) -> bool:
        clean = raw_ip.strip().split("%")[0]
        if not clean:
            return True

        try:
            addr = ipaddress.ip_address(clean)
        except ValueError:
            return True

        if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
            addr = addr.ipv4_mapped

        if (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_multicast
            or addr.is_reserved
            or addr.is_unspecified
        ):
            return True

        return isinstance(addr, ipaddress.IPv4Address) and addr in CGNAT_NETWORK

    @classmethod
    def validate_public_url(
        cls, raw_url: str, resolve_dns: bool = True
    ) -> ParseResult:
        parsed = urlparse(raw_url.strip())

        if parsed.scheme not in ("http", "https"):
            raise SSRFError("Hanya skema http:// dan https:// yang diizinkan.")

        if parsed.username or parsed.password:
            raise SSRFError("URL tidak boleh mengandung kredensial.")

        hostname = (parsed.hostname or "").strip().lower()
        if not hostname:
            raise SSRFError("Hostname URL tidak valid.")

        if hostname == "localhost" or hostname.endswith(cls.FORBIDDEN_HOST_SUFFIXES):
            raise SSRFError(
                "Host lokal atau internal ditolak oleh kebijakan anti-SSRF."
            )

        try:
            ipaddress.ip_address(hostname)
            is_literal_ip = True
        except ValueError:
            is_literal_ip = False

        if is_literal_ip:
            if cls.is_forbidden_ip(hostname):
                raise SSRFError(
                    "Alamat IP privat/loopback ditolak oleh kebijakan anti-SSRF."
                )
            return parsed

        if resolve_dns:
            port = parsed.port or (443 if parsed.scheme == "https" else 80)
            try:
                infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
            except socket.gaierror as exc:
                raise SSRFError(
                    "Domain tidak dapat di-resolve melalui DNS."
                ) from exc

            if not infos:
                raise SSRFError("Domain tidak memiliki alamat DNS yang valid.")

            for info in infos:
                ip_str = info[4][0]
                if cls.is_forbidden_ip(ip_str):
                    raise SSRFError(
                        f"Domain mengarah ke alamat IP terlarang ({ip_str})."
                    )

        return parsed


def is_forbidden_ip(raw_ip: str) -> bool:
    return UrlSecurityValidator.is_forbidden_ip(raw_ip)


def validate_public_url(raw_url: str, resolve_dns: bool = True) -> ParseResult:
    return UrlSecurityValidator.validate_public_url(raw_url, resolve_dns=resolve_dns)
