from urllib.robotparser import RobotFileParser


class RobotsPolicy:
    """Evaluates robots.txt directives for a target path and user agent."""

    def __init__(self, robots_txt: str, user_agent: str = "BrandOpsBot") -> None:
        self.user_agent = user_agent
        self._parser = RobotFileParser()
        self._parser.parse(robots_txt.splitlines())

    def is_allowed(self, target_path: str) -> bool:
        normalized_path = (
            target_path if target_path.startswith("/") else f"/{target_path}"
        )
        return bool(self._parser.can_fetch(self.user_agent, normalized_path))


def is_path_allowed_by_robots(
    robots_txt: str,
    target_path: str,
    user_agent: str = "BrandOpsBot",
) -> bool:
    return RobotsPolicy(robots_txt, user_agent=user_agent).is_allowed(target_path)
