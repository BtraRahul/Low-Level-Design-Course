#include <bits/stdc++.h>
using namespace std;

class Singleton
{
    static Singleton* instance;
    Singleton()
    {
        cout << "Singletone constructor called\n";
    }

public:
    static Singleton *getInstance()
    {
        if (instance == nullptr)
        {
            cout << "Singleton instance assigned\n";
            instance = new Singleton();
        }
        return instance;
    }
};

Singleton* Singleton::instance = nullptr;

static Singleton *instance = nullptr;
int main()
{
    Singleton *s1 = Singleton::getInstance();
    Singleton *s2 = Singleton::getInstance();

    cout << (s1 == s2) << endl;
    return 0;
}