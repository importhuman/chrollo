import httpx

from backend.app.services.llm_errors import format_llm_error


def test_format_llm_error_prefers_payload_message() -> None:
    response = httpx.Response(
        status_code=503,
        json={"error": {"message": "High demand", "status": "UNAVAILABLE"}},
        request=httpx.Request("GET", "https://example.com"),
    )
    error = Exception("fallback")
    error.status_code = 503
    error.message = "litellm.ServiceUnavailableError: fallback"
    error.response = response

    result = format_llm_error(error)

    assert "503 Service Unavailable" in result
    assert "High demand" in result


def test_format_llm_error_uses_payload_status_when_missing_code() -> None:
    response = httpx.Response(
        status_code=503,
        json={"error": {"message": "Busy", "status": "UNAVAILABLE"}},
        request=httpx.Request("GET", "https://example.com"),
    )
    error = Exception("fallback")
    error.status_code = None
    error.message = "fallback"
    error.response = response

    result = format_llm_error(error)

    assert result.startswith("UNAVAILABLE:")
    assert "Busy" in result


def test_format_llm_error_handles_dict_payload_code() -> None:
    error = Exception("fallback")
    error.status_code = None
    error.message = "fallback"
    error.response = {"error": {"message": "Too many requests", "code": 429}}

    result = format_llm_error(error)

    assert "429 Too Many Requests" in result
    assert "Too many requests" in result
