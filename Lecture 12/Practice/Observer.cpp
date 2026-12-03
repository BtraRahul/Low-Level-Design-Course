#include <bits/stdc++.h>
using namespace std;
class ISubscriber
{
public:
    virtual void update() = 0;
};

class IChannel
{

public:
    virtual void subscribe(ISubscriber *subscriber) = 0;
    virtual void unsubscribe(ISubscriber *subscriber) = 0;
    virtual void notifySubscribers() = 0;
};

class Channel : public IChannel
{
    string name, latestVideo;
    vector<ISubscriber *> subscribers;

public:
    Channel(const string &name)
    {
        this->name = name;
        latestVideo = "";
    }
    ~Channel() {}
    void subscribe(ISubscriber *subscriber) override
    {
        subscribers.push_back(subscriber);
    }

    void unsubscribe(ISubscriber *subscriber) override
    {
        subscribers.erase(std::remove(subscribers.begin(), subscribers.end(), subscriber), subscribers.end());
    }

    void notifySubscribers() override
    {
        for (auto subscriber : subscribers)
        {
            subscriber->update();
        }
    }

    void setLatestVideo(const string &title)
    {
        latestVideo = title;
    }
    string getLatestVideo() const
    {
        return latestVideo;
    }
    void uploadVideo(const string &title)
    {
        latestVideo = title;
        cout << "\n[" << name << " uploaded \"" << title << "\"]\n";
        notifySubscribers();
    }
};

class Subscriber : public ISubscriber
{
    string name;
    Channel *channel;

public:
    Subscriber(const string &name, Channel *channel)
    {
        this->name = name;
        this->channel = channel;
    }
    ~Subscriber() {}
    void update() override
    {
        cout << "\n[" << name << " notified of new video: " << channel->getLatestVideo() << "]\n";
    }
};
int main()
{
    Channel *channel = new Channel("CoderArmy");

    Subscriber *subs1 = new Subscriber("Varun", channel);
    Subscriber *subs2 = new Subscriber("Tarun", channel);

    // Varun and Tarun subscribe to CoderArmy
    channel->subscribe(subs1);
    channel->subscribe(subs2);

    // Upload a video: both Varun and Tarun are notified
    channel->uploadVideo("Observer Pattern Tutorial");

    // Varun unsubscribes; Tarun remains subscribed
    channel->unsubscribe(subs1);

    // Upload another video: only Tarun is notified
    channel->uploadVideo("Decorator Pattern Tutorial");
    return 0;
}