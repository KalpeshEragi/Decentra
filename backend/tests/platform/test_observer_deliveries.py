"""FE-17: the observer's read of the event channel's own delivery records. An agent's walk in the City starts only when
an event is really handed to it, so a delivery still pending is not listed, and a page load replays nothing."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core import work_runner
from app.events import channel
from app.events.models import EventDelivery
from app.observer import views


def test_only_deliveries_really_handed_to_a_subscriber_are_listed_after_the_cursor(session_factory, agents):
    with session_factory() as db:
        start = views.deliveries(db)  # a page load: only a cursor
        assert start["items"] == []
        event = channel.publish(db, event_type="ShipmentDispatched", publisher=channel.WAREHOUSE, entity_type="order",
                                entity_id="o-1", entity_version=1, correlation_id="test",
                                payload={"order_ref": "o-1", "item_id": "x", "quantity": "1", "date": "2026-11-03"})
        db.flush()
        copies = list(db.scalars(select(EventDelivery).where(EventDelivery.event_id == event.event_id)
                                 .order_by(EventDelivery.subscriber)))
        assert len(copies) >= 2  # otherwise this test proves nothing
        handed, waiting = copies[0], copies[1]
        handed.status, handed.done_at = work_runner.DONE, datetime.now(timezone.utc) + timedelta(seconds=5)
        db.commit()

        page = views.deliveries(db, datetime.fromisoformat(start["next"]))
        assert [(i["subscriber"], i["type"], i["publisher"]) for i in page["items"]] == [
            (handed.subscriber, "ShipmentDispatched", channel.WAREHOUSE)]
        assert waiting.subscriber not in {i["subscriber"] for i in page["items"]}  # still pending: no walk yet
        assert views.deliveries(db, datetime.fromisoformat(page["next"]))["items"] == []  # read once
