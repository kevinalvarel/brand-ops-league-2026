from urllib.robotparser import RobotFileParser


def is_path_allowed_by_robots(
    robots_txt: str,
    target_path: str,
    user_agent: str = "BrandOpsBot",
) -> bool:
    parser = RobotFileParser()
    parser.parse(robots_txt.splitlines())
    normalized_path = target_path if target_path.startswith("/") else f"/{target_path}"
    return bool(parser.can_fetch(user_agent, normalized_path))

